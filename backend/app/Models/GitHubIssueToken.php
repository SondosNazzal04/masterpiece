<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class GitHubIssueToken extends Model
{
    protected $table = 'github_issue_tokens';

    protected $fillable = ['label', 'scope', 'token'];

    protected $hidden = ['token', 'user_id'];

    protected function casts(): array
    {
        return ['token' => 'encrypted'];
    }
}
