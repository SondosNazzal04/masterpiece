<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminGitHubActivityTest extends TestCase
{
    use RefreshDatabase;

    public function test_repository_url_is_validated_and_commit_activity_is_analyzed(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        Sanctum::actingAs($admin);
        $project = Project::create(['name' => 'Portfolio', 'created_by' => $admin->id]);
        $project->members()->attach($admin);
        $url = "/api/admin/projects/{$project->id}";
        $knownSha = str_repeat('a', 40);
        $secondSha = str_repeat('b', 40);

        $this->patchJson($url, ['github_url' => 'https://github.com.evil.example/test/repo'])
            ->assertUnprocessable()->assertJsonValidationErrors('github_url');
        $this->patchJson($url, ['github_url' => 'https://github.com/teamflow/portfolio.git/'])->assertOk()
            ->assertJsonPath('project.github_url', 'https://github.com/teamflow/portfolio');
        $this->getJson('/api/projects')->assertOk()->assertJsonMissingPath('projects.0.github_url');

        Http::preventStrayRequests();
        Http::fake([
            'https://api.github.com/repos/teamflow/portfolio/commits?*' => Http::response([
                ['sha' => $knownSha, 'commit' => ['message' => "update\n\nLonger description"]],
                ['sha' => $secondSha, 'commit' => ['message' => 'Add responsive navigation']],
            ]),
            "https://api.github.com/repos/teamflow/portfolio/commits/{$knownSha}" => Http::response(['files' => [
                ['filename' => 'config/.env'], ['filename' => 'config/.env.example'], ['filename' => 'index.html'],
            ]]),
            "https://api.github.com/repos/teamflow/portfolio/commits/{$secondSha}" => Http::response([], 429),
        ]);

        $this->getJson("{$url}/github")->assertOk()->assertJsonPath('state', 'available')
            ->assertJsonPath('filenames_checked', 1)->assertJsonPath('commits.0.subject', 'update')
            ->assertJsonPath('commits.0.vague', true)->assertJsonPath('commits.0.potential_sensitive_files', ['config/.env'])
            ->assertJsonPath('commits.1.vague', false)->assertJsonPath('commits.1.potential_sensitive_files', null);
        $this->getJson("{$url}/github")->assertOk();
        Http::assertSentCount(3);
    }

    public function test_missing_and_rate_limited_repositories_have_explanatory_states(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        Sanctum::actingAs($admin);
        $project = Project::create(['name' => 'Portfolio', 'created_by' => $admin->id]);
        $url = "/api/admin/projects/{$project->id}/github";
        Http::fake(['https://api.github.com/*' => Http::response([], 403, ['X-RateLimit-Remaining' => '0'])]);

        $this->getJson($url)->assertOk()->assertJsonPath('state', 'unconfigured');
        Http::assertNothingSent();
        $project->update(['github_url' => 'https://github.com/teamflow/portfolio']);
        $this->getJson($url)->assertOk()->assertJsonPath('state', 'unavailable')
            ->assertJsonPath('message', 'GitHub rate limit reached. Try again later.');
    }
}
