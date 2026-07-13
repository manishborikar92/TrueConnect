<?php

namespace App\Http\Controllers;

use App\Models\Post;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class SearchController extends Controller
{
    /**
     * Perform natural language semantic search across posts.
     */
    public function search(Request $request)
    {
        $request->validate([
            'q' => 'required|string',
        ]);

        $query = $request->input('q');

        // 1. Get embedding for the query
        $queryEmbedding = $this->getEmbedding($query);
        $vectorString = '[' . implode(',', $queryEmbedding) . ']';

        // 2. Perform cosine similarity query
        // Cosine similarity = 1 - Cosine distance (<=> operator in pgvector)
        $posts = Post::with('author:id,name,avatar_url')
            ->selectRaw("
                posts.*,
                (1.0 - (posts.embedding <=> '{$vectorString}'::vector)) AS similarity
            ")
            ->orderByRaw("posts.embedding <=> '{$vectorString}'::vector ASC")
            ->limit(10)
            ->get();

        return response()->json([
            'query' => $query,
            'results' => $posts,
        ]);
    }

    /**
     * Helper to obtain the query vector embedding.
     */
    private function getEmbedding(string $text): array
    {
        $serviceUrl = env('EMBEDDING_SERVICE_URL', 'http://127.0.0.1:8001');

        try {
            $response = Http::timeout(3)->post("{$serviceUrl}/embed", [
                'text' => $text,
            ]);

            if ($response->successful()) {
                return $response->json('embedding');
            }
        } catch (\Exception $e) {
            Log::warning("Search embedding service call failed: " . $e->getMessage() . ". Using PHP deterministic fallback.");
        }

        return $this->generateFallbackEmbedding($text);
    }

    /**
     * Generate a deterministic 384-dimensional unit vector based on text hash.
     */
    private function generateFallbackEmbedding(string $text): array
    {
        $hash = hash('sha256', $text);
        $seed = hexdec(substr($hash, 0, 8)) % mt_getrandmax();
        mt_srand($seed);

        $vector = [];
        for ($i = 0; $i < 384; $i++) {
            $vector[] = (mt_rand() / mt_getrandmax()) * 2 - 1;
        }

        $squaresSum = array_sum(array_map(fn($x) => $x * $x, $vector));
        $magnitude = sqrt($squaresSum);

        if ($magnitude > 0) {
            $vector = array_map(fn($x) => $x / $magnitude, $vector);
        }

        return $vector;
    }
}
