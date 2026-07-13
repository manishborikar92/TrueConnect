<?php

namespace App\Http\Controllers;

use App\Models\Post;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class PostController extends Controller
{
    /**
     * Create a new post.
     */
    public function store(Request $request)
    {
        $request->validate([
            'content' => 'required|string',
            'image_url' => 'nullable|url',
            'is_polished' => 'nullable|boolean',
        ]);

        $content = $request->input('content');
        $imageUrl = $request->input('image_url');
        $isPolished = $request->boolean('is_polished', false);

        // 1. Calculate authenticity score
        $authenticityScore = $this->calculateAuthenticityScore($content, $isPolished);

        // 2. Obtain vector embedding from Python service
        $embedding = $this->getEmbedding($content);

        // 3. Create the post
        $post = Post::create([
            'user_id' => $request->user()->id,
            'content' => $content,
            'image_url' => $imageUrl,
            'authenticity_score' => $authenticityScore,
            'is_polished' => $isPolished,
            'embedding' => $embedding,
        ]);

        // Load the author relationship
        $post->load('author:id,name,avatar_url');

        return response()->json($post, 201);
    }

    /**
     * Helper to calculate authenticity score.
     */
    private function calculateAuthenticityScore(string $content, bool $isPolished): float
    {
        $score = 0.8; // Base authenticity score

        // Image polish penalty / reward
        if (! $isPolished) {
            $score += 0.2; // Bonus for raw/unfiltered post
        } else {
            $score -= 0.4; // Penalty for polished images
        }

        // Hype words dictionary
        $hypeWords = [
            'excited', 'humbled', 'blessed', 'announcement', 'giveaway',
            'synergy', 'disrupt', 'revolutionary', 'optimized', 'game-changer',
            'proud to announce', 'thrilled', 'launching', 'next-level'
        ];

        // Case-insensitive check for hype words
        $lowerContent = strtolower($content);
        $hypeCount = 0;
        foreach ($hypeWords as $word) {
            if (str_contains($lowerContent, $word)) {
                $hypeCount++;
            }
        }

        // Deduct 0.3 per unique hype word
        $score -= ($hypeCount * 0.3);

        // Bound between 0.1 and 1.0
        return max(0.1, min(1.0, $score));
    }

    /**
     * Helper to obtain the 384-dimensional vector embedding.
     */
    private function getEmbedding(string $text): array
    {
        $serviceUrl = env('EMBEDDING_SERVICE_URL', 'http://127.0.0.1:8001');

        try {
            // Call Python FastAPI service with a 3-second timeout
            $response = Http::timeout(3)->post("{$serviceUrl}/embed", [
                'text' => $text,
            ]);

            if ($response->successful()) {
                return $response->json('embedding');
            }
        } catch (\Exception $e) {
            Log::warning("Embedding service call failed: " . $e->getMessage() . ". Using PHP deterministic fallback.");
        }

        // Fallback to local deterministic generator if service is down
        return $this->generateFallbackEmbedding($text);
    }

    /**
     * Generate a deterministic 384-dimensional unit vector based on text hash.
     */
    private function generateFallbackEmbedding(string $text): array
    {
        $hash = hash('sha256', $text);
        // Use first 8 characters as a seed
        $seed = hexdec(substr($hash, 0, 8)) % mt_getrandmax();
        mt_srand($seed);

        $vector = [];
        for ($i = 0; $i < 384; $i++) {
            // Value between -1.0 and 1.0
            $vector[] = (mt_rand() / mt_getrandmax()) * 2 - 1;
        }

        // Normalize to unit length (L2 norm)
        $squaresSum = array_sum(array_map(fn($x) => $x * $x, $vector));
        $magnitude = sqrt($squaresSum);

        if ($magnitude > 0) {
            $vector = array_map(fn($x) => $x / $magnitude, $vector);
        }

        return $vector;
    }
}
