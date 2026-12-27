<?php

namespace App\Models;

use Database\Factories\TaskFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Task extends Model
{
    /** @use HasFactory<TaskFactory> */
    use HasFactory;

    protected $fillable = [
        'code',
        'project_id',
        'title',
        'description',
        'status',
        'priority',
        'difficulty',
        'assignee_id',
        'due_date',
    ];

    protected $hidden = ['github_issue_repository', 'github_issue_key', 'github_issue_unconfirmed'];

    protected function casts(): array
    {
        return [
            'due_date' => 'date',
            'difficulty' => 'integer',
            'github_issue_unconfirmed' => 'boolean',
            'github_issue_needs_setup' => 'boolean',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignee_id');
    }

    public function blockers(): HasMany
    {
        return $this->hasMany(TaskBlocker::class);
    }

    public function checklistItems(): HasMany
    {
        return $this->hasMany(TaskDod::class);
    }

    public function scopeOverdue(Builder $query): Builder
    {
        return $query->where('status', '!=', 'done')->where('due_date', '<', today()->toDateString());
    }
}
