<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'username',
        'email',
        'password',
        'role',
        'status',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
        'skills_profile',
        'github_issue_token',
        'github_setup_skipped',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'skills_profile' => 'array',
            'github_issue_token' => 'encrypted',
            'github_setup_skipped' => 'boolean',
        ];
    }

    public function githubIssueSetup(): array
    {
        return [
            'token_saved' => $this->getRawOriginal('github_issue_token') !== null || $this->githubIssueTokens()->exists(),
            'setup_skipped' => (bool) $this->github_setup_skipped,
            'server_configured' => $this->id === config('services.github_issues.lead_id')
                && filled(config('services.github_issues.token')),
        ];
    }

    public function scopeMatchesActiveIdentifier(Builder $query, string $identifier): Builder
    {
        return $query->where('status', 'active')->where(fn (Builder $accounts) => $accounts
            ->where('email', $identifier)->orWhere('username', $identifier));
    }

    public function githubIssueTokens(): HasMany
    {
        return $this->hasMany(GitHubIssueToken::class);
    }

    public function connections(): BelongsToMany
    {
        return $this->belongsToMany(self::class, 'user_connections', 'user_id', 'connection_id');
    }

    public function createdProjects(): HasMany
    {
        return $this->hasMany(Project::class, 'created_by');
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    public function projects(): BelongsToMany
    {
        return $this->belongsToMany(Project::class, 'memberships')
            ->withPivot('joined_at')
            ->withTimestamps();
    }

    public function sentInvitations(): HasMany
    {
        return $this->hasMany(ProjectInvitation::class, 'invited_by');
    }

    public function receivedInvitations(): HasMany
    {
        return $this->hasMany(ProjectInvitation::class, 'user_id');
    }
}
