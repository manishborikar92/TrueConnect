<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Interaction extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'post_id',
        'type', // 'view', 'reply', 'reaction'
        'value', // Reaction name or reply text
    ];

    /**
     * User who interacted.
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Post being interacted with.
     */
    public function post(): BelongsTo
    {
        return $this->belongsTo(Post::class);
    }
}
