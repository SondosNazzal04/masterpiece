<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ContentReport extends Model
{
    public const FIELDS = [
        'project' => ['name', 'description'],
        'task' => ['title', 'description'],
        'user' => ['name', 'username'],
    ];

    protected $fillable = [
        'reported_by', 'subject_user_id', 'reviewed_by', 'target_type', 'target_id', 'field',
        'snapshot', 'content_hash', 'reason', 'status', 'action', 'review_note', 'reviewed_at',
    ];

    protected $hidden = ['content_hash'];

    protected function casts(): array
    {
        return ['reviewed_at' => 'datetime'];
    }

    public function reporter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reported_by');
    }

    public function subject(): BelongsTo
    {
        return $this->belongsTo(User::class, 'subject_user_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public static function targets(string $type)
    {
        return match ($type) {
            'project' => Project::query(),
            'task' => Task::query(),
            'user' => User::query(),
        };
    }
}
