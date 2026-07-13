<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Post;
use App\Models\Interaction;
use App\Models\Follow;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TrueConnectTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Test post creation and authenticity score calculation.
     */
    public function test_post_creation_and_authenticity_calculation(): void
    {
        $user = User::factory()->create();

        // 1. Raw post (unfiltered, no hype words)
        $response = $this->actingAs($user)
            ->postJson('/api/posts', [
                'content' => 'Just cooking some simple rice and beans tonight. Nothing fancy.',
                'image_url' => null,
                'is_polished' => false,
            ]);

        $response->assertStatus(201);
        $this->assertEquals(1.0, $response->json('authenticity_score'));
        $this->assertDatabaseHas('posts', [
            'content' => 'Just cooking some simple rice and beans tonight. Nothing fancy.',
            'authenticity_score' => 1.0,
            'is_polished' => false,
        ]);

        // 2. Highly polished, hyped post
        $response2 = $this->actingAs($user)
            ->postJson('/api/posts', [
                'content' => 'Super excited to announce our next-level launch! Blessed with revolutionary synergy.',
                'image_url' => 'https://example.com/image.jpg',
                'is_polished' => true,
            ]);

        $response2->assertStatus(201);
        // Base 0.8 - 0.4 (polished) - 3*0.3 (excited, announce, next-level) -> 0.1 minimum
        $this->assertEquals(0.1, $response2->json('authenticity_score'));
    }

    /**
     * Test interaction logging endpoint.
     */
    public function test_interaction_logging(): void
    {
        $user = User::factory()->create();
        $post = Post::create([
            'user_id' => $user->id,
            'content' => 'Sample post content for interactions test.',
            'authenticity_score' => 1.0,
            'is_polished' => false,
            'embedding' => array_fill(0, 384, 0.1),
        ]);

        $response = $this->actingAs($user)
            ->postJson('/api/interactions', [
                'post_id' => $post->id,
                'type' => 'reaction',
                'value' => 'love',
            ]);

        $response->assertStatus(201);
        $response->assertJson(['status' => 'success']);

        $this->assertDatabaseHas('interactions', [
            'user_id' => $user->id,
            'post_id' => $post->id,
            'type' => 'reaction',
            'value' => 'love',
        ]);
    }

    /**
     * Test feed personalization and ranking scoring.
     */
    public function test_personalized_feed_ranking(): void
    {
        $user1 = User::factory()->create(['name' => 'User One']);
        $user2 = User::factory()->create(['name' => 'User Two']);
        $user3 = User::factory()->create(['name' => 'User Three']);

        // Create follows: User 1 follows User 2
        Follow::create([
            'follower_id' => $user1->id,
            'following_id' => $user2->id,
        ]);

        // Create posts
        // Post A by User 2 (followed by User 1, who interacts with them)
        $postA = Post::create([
            'user_id' => $user2->id,
            'content' => 'Deep conversation today.',
            'authenticity_score' => 1.0,
            'is_polished' => false,
            'embedding' => array_fill(0, 384, 0.1),
            'created_at' => now()->subMinutes(10),
        ]);

        // Post B by User 3 (not followed, no interaction, older)
        $postB = Post::create([
            'user_id' => $user3->id,
            'content' => 'Corporate synergy presentation slides.',
            'authenticity_score' => 0.4,
            'is_polished' => true,
            'embedding' => array_fill(0, 384, -0.1),
            'created_at' => now()->subDays(2),
        ]);

        // Seed some view and reaction interactions from User 1 to User 2's post
        Interaction::create([
            'user_id' => $user1->id,
            'post_id' => $postA->id,
            'type' => 'view',
        ]);
        Interaction::create([
            'user_id' => $user1->id,
            'post_id' => $postA->id,
            'type' => 'reaction',
            'value' => 'like',
        ]);

        // Fetch feed for User 1
        $response = $this->actingAs($user1)
            ->getJson('/api/feed');

        $response->assertStatus(200);
        $response->assertJsonStructure([
            'data',
            'current_page',
            'last_page',
            'per_page',
            'total',
        ]);

        $postsInFeed = $response->json('data');
        $this->assertCount(2, $postsInFeed);

        // Post A must rank higher than Post B because of:
        // 1. Follower bonus (User 1 follows User 2)
        // 2. High interaction counts (view + reaction)
        // 3. High authenticity score (1.0 vs 0.4)
        // 4. Low time decay (10 minutes old vs 2 days old)
        $this->assertEquals($postA->id, $postsInFeed[0]['id']);
        $this->assertEquals($postB->id, $postsInFeed[1]['id']);
        
        $this->assertGreaterThan($postsInFeed[1]['ranking_score'], $postsInFeed[0]['ranking_score']);
    }

    /**
     * Test semantic search behavior.
     */
    public function test_semantic_search_endpoint(): void
    {
        $user = User::factory()->create();

        // Create posts with distinct vectors
        $post1 = Post::create([
            'user_id' => $user->id,
            'content' => 'I love eating cheese and drinking wine in France.',
            'authenticity_score' => 1.0,
            'is_polished' => false,
            'embedding' => array_fill(0, 384, 0.05), // near 0
        ]);

        $response = $this->actingAs($user)
            ->getJson('/api/search?q=delicious+dairy');

        $response->assertStatus(200);
        $response->assertJsonStructure([
            'query',
            'results' => [
                '*' => [
                    'id',
                    'content',
                    'authenticity_score',
                    'similarity',
                    'author',
                ]
            ]
        ]);

        $this->assertNotEmpty($response->json('results'));
    }
}
