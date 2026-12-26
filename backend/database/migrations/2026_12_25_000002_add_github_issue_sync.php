<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->text('github_issue_token')->nullable();
            $table->string('github_issue_repository')->nullable();
        });
        Schema::table('tasks', function (Blueprint $table) {
            $table->string('github_issue_url')->nullable();
            $table->string('github_issue_error')->nullable();
            $table->string('github_issue_repository')->nullable();
            $table->uuid('github_issue_key')->nullable();
            $table->boolean('github_issue_unconfirmed')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->dropColumn([
                'github_issue_url', 'github_issue_error', 'github_issue_repository',
                'github_issue_key', 'github_issue_unconfirmed',
            ]);
        });
        Schema::table('projects', function (Blueprint $table) {
            $table->dropColumn(['github_issue_token', 'github_issue_repository']);
        });
    }
};
