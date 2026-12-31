<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SkillsProfileTest extends TestCase
{
    use RefreshDatabase;

    public function test_profile_is_shared_only_with_current_project_members(): void
    {
        [$lead, $owner, $outsider] = User::factory()->count(3)->create()->all();
        $project = Project::factory()->for($lead, 'leader')->create(['name' => 'Demo']);
        $project->members()->attach([$lead->id, $owner->id]);
        $url = "/api/users/{$owner->id}/skills-profile";
        Sanctum::actingAs($owner);
        $this->getJson($url)->assertOk()->assertJsonCount(0, 'skills');
        $profile = ['skills' => ['Laravel'], 'projects' => [
            ['name' => 'Planner', 'url' => 'https://example.com', 'contribution' => 'Built the API'],
        ]];
        $this->putJson('/api/user/skills-profile', $profile)->assertOk()->assertJson($profile);
        $this->putJson('/api/user/skills-profile', ['skills' => ['PHP', 'php'], 'projects' => []])->assertUnprocessable();
        Sanctum::actingAs($lead);
        $this->getJson($url)->assertOk()->assertJson($profile);
        $this->getJson("/api/projects/{$project->id}")->assertOk()->assertJsonFragment(['skills' => ['Laravel']]);
        $this->putJson($url, ['skills' => [], 'projects' => []])->assertStatus(405);
        $this->postJson("/api/projects/{$project->id}/tasks", ['title' => 'Plan demo'])
            ->assertCreated()->assertJsonPath('task.assignee_id', null);
        $project->members()->detach($lead->id);
        $this->getJson($url)->assertNotFound();
        Sanctum::actingAs($outsider);
        $this->getJson($url)->assertNotFound();
        Sanctum::actingAs($owner);
        $this->putJson('/api/user/skills-profile', ['skills' => [], 'projects' => []])
            ->assertOk()->assertJsonCount(0, 'projects');
    }
}
