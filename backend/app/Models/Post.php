<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Post extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'content',
        'image_url',
        'authenticity_score',
        'is_polished',
        'embedding',
    ];

    protected $casts = [
        'is_polished' => 'boolean',
        'authenticity_score' => 'double',
    ];

    /**
     * Getter for vector embedding.
     * PostgreSQL pgvector returns it as "[0.1,0.2,...]". We convert it to a float array.
     */
    public function getEmbeddingAttribute($value)
    {
        if (is_string($value)) {
            // Convert "[0.1,0.2,...]" to array of floats
            $trimmed = trim($value, '[]');
            if ($trimmed === '') {
                return [];
            }
            return array_map('floatval', explode(',', $trimmed));
        }
        return $value;
    }

    /**
     * Setter for vector embedding.
     * We convert array of floats to PostgreSQL vector format "[0.1,0.2,...]".
     */
    public function setEmbeddingAttribute($value)
    {
        if (is_array($value)) {
            $this->attributes['embedding'] = '[' . implode(',', $value) . ']';
        } else {
            $this->attributes['embedding'] = $value;
        }
    }

    /**
     * Post author.
     */
    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /**
     * Post interactions.
     */
    public function interactions(): HasMany
    {
        return $this->hasMany(Interaction::class);
    }
}
