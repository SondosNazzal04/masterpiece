<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class WorkspacePerformanceTest extends TestCase
{
    use RefreshDatabase;

    public function test_workspace_and_bulk_board_are_private_and_membership_scoped(): void
    {
        [$member, $outsider] = User::factory()->count(2)->create()->all();
        $mine = Project::factory()->for($member, 'leader')->create(['name' => 'Member project']);
        $mine->members()->attach($member->id);
        $mine->tasks()->create(['title' => 'My task', 'assignee_id' => $member->id]);
        $other = Project::factory()->for($outsider, 'leader')->create(['name' => 'Other project']);
        $other->members()->attach($outsider->id);
        $other->tasks()->create(['title' => 'Private task', 'assignee_id' => $outsider->id]);
        $this->getJson('/api/workspace')->assertUnauthorized();
        $this->getJson('/api/board')->assertUnauthorized();
        Sanctum::actingAs($member);
        $workspace = $this->getJson('/api/workspace')->assertOk()->assertJsonCount(1, 'projects')
            ->assertJsonPath('projects.0.id', $mine->id)->assertJsonMissingPath('user.password')
            ->assertJsonMissingPath('user.github_issue_token');
        $this->assertStringContainsString('no-store', $workspace->headers->get('Cache-Control'));
        $board = $this->getJson('/api/board')->assertOk()->assertJsonCount(1, 'boards')
            ->assertJsonPath("boards.{$mine->id}.tasks.0.title", 'My task')
            ->assertJsonMissingPath("boards.{$other->id}");
        $this->assertStringContainsString('no-store', $board->headers->get('Cache-Control'));
        $this->assertSame($this->getJson("/api/projects/{$mine->id}/tasks")->json(), $board->json("boards.{$mine->id}"));
    }
}
