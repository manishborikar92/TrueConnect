<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // Enable pgvector extension
        \DB::statement('CREATE EXTENSION IF NOT EXISTS vector');

        Schema::create('posts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->onDelete('cascade');
            $table->text('content');
            $table->string('image_url')->nullable();
            $table->double('authenticity_score')->default(1.0);
            $table->boolean('is_polished')->default(false);
            $table->timestamps();

            // Indexes
            $table->index('user_id');
            $table->index('created_at');
        });

        // Add vector column (384 dimensions for all-MiniLM-L6-v2)
        \DB::statement('ALTER TABLE posts ADD COLUMN embedding vector(384)');

        // Create HNSW index for cosine similarity search
        \DB::statement('CREATE INDEX posts_embedding_hnsw_idx ON posts USING hnsw (embedding vector_cosine_ops)');
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('posts');
    }
};
