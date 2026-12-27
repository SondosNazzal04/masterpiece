<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->text('github_issue_token')->nullable();
            $table->boolean('github_setup_skipped')->default(false);
        });
        Schema::table('tasks', function (Blueprint $table) {
            $table->boolean('github_issue_needs_setup')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('tasks', fn (Blueprint $table) => $table->dropColumn('github_issue_needs_setup'));
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn(['github_issue_token', 'github_setup_skipped']));
    }
};
