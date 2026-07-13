<?php

namespace App\Http\Controllers;

use App\Models\Interaction;
use Illuminate\Http\Request;

class InteractionController extends Controller
{
    /**
     * Log a user interaction against a post.
     */
    public function store(Request $request)
    {
        $request->validate([
            'post_id' => 'required|integer|exists:posts,id',
            'type' => 'required|string|in:view,reply,reaction',
            'value' => 'nullable|string',
        ]);

        Interaction::create([
            'user_id' => $request->user()->id,
            'post_id' => $request->input('post_id'),
            'type' => $request->input('type'),
            'value' => $request->input('value'),
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Interaction logged successfully'
        ], 201);
    }
}
