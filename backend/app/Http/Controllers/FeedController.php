<?php

namespace App\Http\Controllers;

use App\Models\Post;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class FeedController extends Controller
{
    /**
     * Get the personalized real connections feed.
     */
    public function index(Request $request)
    {
        $user = $request->user();
        $userId = $user->id;

        // 1. Calculate the User Interest Vector (average embedding of posts interacted with in last 30 days)
        $userInterestVector = $this->getUserInterestVector($userId);

        // 2. Build the ranking query
        $query = Post::with('author:id,name,avatar_url');

        // Subquery for relationship interactions in the last 30 days
        $query->leftJoin(DB::raw("(
            SELECT 
                p.user_id AS author_id,
                SUM(CASE 
                    WHEN i.type = 'view' THEN 1.0 
                    WHEN i.type = 'reaction' THEN 3.0 
                    WHEN i.type = 'reply' THEN 5.0 
                    ELSE 0.0 
                END) as interaction_weight
            FROM interactions i
            JOIN posts p ON i.post_id = p.id
            WHERE i.user_id = {$userId} AND i.created_at >= NOW() - INTERVAL '30 days'
            GROUP BY p.user_id
        ) as rel"), 'rel.author_id', '=', 'posts.user_id');

        // Left join follows to check if following
        $query->leftJoin('follows', function ($join) use ($userId) {
            $join->on('follows.following_id', '=', 'posts.user_id')
                 ->where('follows.follower_id', '=', $userId);
        });

        // Construct semantic similarity expression
        if ($userInterestVector !== null) {
            $vectorString = '[' . implode(',', $userInterestVector) . ']';
            // Cosine similarity = 1 - Cosine distance
            // Cosine similarity mapped to [0,1] range: (1 + cos_sim) / 2
            $semanticExpr = "COALESCE((1.0 + (1.0 - (posts.embedding <=> '{$vectorString}'::vector))) / 2.0, 0.5)";
        } else {
            $semanticExpr = "0.5";
        }

        // Mathematical formulation:
        // RawScore = 0.4 * AuthenticityScore + 0.3 * RelationshipDepth + 0.3 * SemanticSimilarity
        // RelationshipDepth = LEAST(1.0, ln(1 + interaction_weight)/ln(100) + (0.2 if following else 0.0))
        // TimeDecay = 1.0 / POWER(((AgeInHours / 24.0) + 1.0), 1.5)
        // FinalScore = RawScore * TimeDecay
        
        $selectRaw = "
            posts.*,
            (
                0.4 * posts.authenticity_score +
                0.3 * LEAST(1.0, COALESCE(LN(1.0 + rel.interaction_weight) / LN(100.0), 0.0) + CASE WHEN follows.id IS NOT NULL THEN 0.2 ELSE 0.0 END) +
                0.3 * {$semanticExpr}
            ) * (1.0 / POWER(((EXTRACT(EPOCH FROM (NOW() - posts.created_at)) / 3600.0) / 24.0) + 1.0, 1.5)) AS ranking_score
        ";

        $query->selectRaw($selectRaw);
        
        // Sort by ranking score descending
        $query->orderBy('ranking_score', 'DESC');

        // Paginate results (20 per page)
        $paginated = $query->paginate(20);

        return response()->json($paginated);
    }

    /**
     * Reconstruct the User Interest Vector (384 dimensions)
     */
    private function getUserInterestVector(int $userId): ?array
    {
        $interactedEmbeddings = DB::table('interactions')
            ->join('posts', 'interactions.post_id', '=', 'posts.id')
            ->where('interactions.user_id', $userId)
            ->whereIn('interactions.type', ['reaction', 'reply'])
            ->where('interactions.created_at', '>=', now()->subDays(30))
            ->pluck('posts.embedding');

        if ($interactedEmbeddings->isEmpty()) {
            return null;
        }

        $vectors = [];
        foreach ($interactedEmbeddings as $emb) {
            if (is_string($emb)) {
                $trimmed = trim($emb, '[]');
                if ($trimmed !== '') {
                    $vectors[] = array_map('floatval', explode(',', $trimmed));
                }
            } elseif (is_array($emb)) {
                $vectors[] = $emb;
            }
        }

        if (empty($vectors)) {
            return null;
        }

        $dim = count($vectors[0]);
        $count = count($vectors);
        $avgVector = array_fill(0, $dim, 0.0);

        for ($i = 0; $i < $dim; $i++) {
            $sum = 0.0;
            foreach ($vectors as $v) {
                $sum += $v[$i] ?? 0.0;
            }
            $avgVector[$i] = $sum / $count;
        }

        // Normalize to unit length (L2 norm)
        $squaresSum = array_sum(array_map(fn($x) => $x * $x, $avgVector));
        $magnitude = sqrt($squaresSum);

        if ($magnitude > 0) {
            $avgVector = array_map(fn($x) => $x / $magnitude, $avgVector);
        }

        return $avgVector;
    }
}
