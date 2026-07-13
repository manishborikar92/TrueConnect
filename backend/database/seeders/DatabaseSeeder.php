<?php

namespace Database\Seeders;

use App\Models\User;
use App\Models\Post;
use App\Models\Follow;
use App\Models\Interaction;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // 1. Create Users
        $manish = User::create([
            'name' => 'Manish Borikar',
            'email' => 'manish@trueconnect.com',
            'password' => Hash::make('password'),
            'avatar_url' => 'https://api.dicebear.com/7.x/adventurer/svg?seed=Manish',
        ]);

        $jane = User::create([
            'name' => 'Jane Doe',
            'email' => 'jane@trueconnect.com',
            'password' => Hash::make('password'),
            'avatar_url' => 'https://api.dicebear.com/7.x/adventurer/svg?seed=Jane',
        ]);

        $bob = User::create([
            'name' => 'Bob Smith',
            'email' => 'bob@trueconnect.com',
            'password' => Hash::make('password'),
            'avatar_url' => 'https://api.dicebear.com/7.x/adventurer/svg?seed=Bob',
        ]);

        $alice = User::create([
            'name' => 'Alice Johnson',
            'email' => 'alice@trueconnect.com',
            'password' => Hash::make('password'),
            'avatar_url' => 'https://api.dicebear.com/7.x/adventurer/svg?seed=Alice',
        ]);

        // 2. Create Follows
        // Manish follows Jane and Bob
        Follow::create(['follower_id' => $manish->id, 'following_id' => $jane->id]);
        Follow::create(['follower_id' => $manish->id, 'following_id' => $bob->id]);
        // Jane follows Manish and Alice
        Follow::create(['follower_id' => $jane->id, 'following_id' => $manish->id]);
        Follow::create(['follower_id' => $jane->id, 'following_id' => $alice->id]);

        // 3. Create Posts (various authenticity and styles)
        $postsData = [
            [
                'user_id' => $jane->id,
                'content' => "Just walking down the street, it's raining, and I'm totally soaked. Real life is messy but beautiful.",
                'image_url' => null,
                'is_polished' => false,
                'authenticity_score' => 1.0, // base 0.8 + 0.2 raw
                'created_at' => now()->subHours(2),
            ],
            [
                'user_id' => $bob->id,
                'content' => "Had a deep, exhausting talk with my brother today. Relationships are hard, but they are the only things that truly matter.",
                'image_url' => null,
                'is_polished' => false,
                'authenticity_score' => 1.0,
                'created_at' => now()->subHours(5),
            ],
            [
                'user_id' => $alice->id,
                'content' => "I am super excited and humbled to announce that we are launching our new revolutionary synergy platform today! Blessed to work with such game-changers.",
                'image_url' => 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=500',
                'is_polished' => true,
                'authenticity_score' => 0.1, // 0.8 base - 0.4 polished - 0.9 (3 hype words) -> capped at 0.1
                'created_at' => now()->subHours(1),
            ],
            [
                'user_id' => $bob->id,
                'content' => "Next-level optimization! Proud to announce our new revolutionary product launch. Let's disrupt the space!",
                'image_url' => 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=500',
                'is_polished' => true,
                'authenticity_score' => 0.1,
                'created_at' => now()->subHours(12),
            ],
            [
                'user_id' => $jane->id,
                'content' => "Cooking some simple tomato pasta tonight. Nothing fancy, just good food.",
                'image_url' => null,
                'is_polished' => false,
                'authenticity_score' => 1.0,
                'created_at' => now()->subDays(1),
            ],
            [
                'user_id' => $alice->id,
                'content' => "Enjoying a quiet sunset by the lake, listening to birds. No filters needed.",
                'image_url' => 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=500',
                'is_polished' => false,
                'authenticity_score' => 1.0,
                'created_at' => now()->subDays(2),
            ],
            [
                'user_id' => $jane->id,
                'content' => "My favorite coffee shop was closed today, so I made instant coffee and it tasted like mud. A great start to the week.",
                'image_url' => null,
                'is_polished' => false,
                'authenticity_score' => 1.0,
                'created_at' => now()->subDays(3),
            ],
            [
                'user_id' => $bob->id,
                'content' => "Stuck in traffic for two hours. Listening to a podcast about history. Quite relaxing actually.",
                'image_url' => null,
                'is_polished' => false,
                'authenticity_score' => 1.0,
                'created_at' => now()->subDays(4),
            ],
        ];

        $createdPosts = [];
        foreach ($postsData as $data) {
            $embedding = $this->generateSeederEmbedding($data['content']);
            $post = Post::create([
                'user_id' => $data['user_id'],
                'content' => $data['content'],
                'image_url' => $data['image_url'],
                'is_polished' => $data['is_polished'],
                'authenticity_score' => $data['authenticity_score'],
                'embedding' => $embedding,
                'created_at' => $data['created_at'],
                'updated_at' => $data['created_at'],
            ]);
            $createdPosts[] = $post;
        }

        // 4. Create Interactions (logging history to form relationship depth and interest signals)
        // Let's make Manish interact heavily with Jane
        // Jane's posts: indices 0 (rain), 4 (pasta), 6 (coffee)
        
        // 10 Views on Jane's rain post (id: 1)
        for ($i = 0; $i < 10; $i++) {
            Interaction::create([
                'user_id' => $manish->id,
                'post_id' => $createdPosts[0]->id,
                'type' => 'view',
                'created_at' => now()->subDays(1),
            ]);
        }
        
        // 3 Reactions on Jane's pasta post (id: 5)
        for ($i = 0; $i < 3; $i++) {
            Interaction::create([
                'user_id' => $manish->id,
                'post_id' => $createdPosts[4]->id,
                'type' => 'reaction',
                'value' => 'love',
                'created_at' => now()->subHours(10),
            ]);
        }

        // 2 Replies on Jane's coffee post (id: 7)
        Interaction::create([
            'user_id' => $manish->id,
            'post_id' => $createdPosts[6]->id,
            'type' => 'reply',
            'value' => 'Instant coffee is a crime!',
            'created_at' => now()->subHours(4),
        ]);
        Interaction::create([
            'user_id' => $manish->id,
            'post_id' => $createdPosts[6]->id,
            'type' => 'reply',
            'value' => 'Hope tomorrow is better!',
            'created_at' => now()->subHours(2),
        ]);

        // Manish interacts mildly with Bob
        // Bob's posts: indices 1 (talk), 3 (synergy), 7 (traffic)
        Interaction::create([
            'user_id' => $manish->id,
            'post_id' => $createdPosts[1]->id,
            'type' => 'view',
            'created_at' => now()->subHours(12),
        ]);
        Interaction::create([
            'user_id' => $manish->id,
            'post_id' => $createdPosts[1]->id,
            'type' => 'reaction',
            'value' => 'support',
            'created_at' => now()->subHours(11),
        ]);

        // No interactions between Manish and Alice to test low relationship depth
    }

    /**
     * Generate deterministic 384d embedding vector for seeding.
     */
    private function generateSeederEmbedding(string $text): array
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
