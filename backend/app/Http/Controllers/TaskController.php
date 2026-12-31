<?php

namespace App\Http\Controllers;

use App\Models\Project;
use App\Models\Task;
use App\Services\GitHubIssueSync;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class TaskController extends Controller
{
    public function index(Request $request, Project $project, GitHubIssueSync $issues): JsonResponse
    {
        $this->requireMembership($request, $project);

        return response()->json([
            'members' => $project->members()->orderBy('name')->get(['users.id', 'users.name'])
                ->makeHidden('pivot'),
            'tasks' => $project->tasks()->with('assignee:id,name')->latest('id')->get(),
            'github_issue_configured' => $project->created_by === $request->user()->id && $issues->configured($project),
        ]);
    }

    public function store(Request $request, Project $project, GitHubIssueSync $issues): JsonResponse
    {
        $this->requireMembership($request, $project);
        abort_unless($project->created_by === $request->user()->id, 403);

        $data = $this->taskDetails($request, $project);

        $task = $issues->createTask($project, $data);
        $task = $issues->sync($project, $task)->load('assignee:id,name');

        return response()->json(['task' => $task], 201);
    }

    public function updateDetails(Request $request, Project $project, Task $task): JsonResponse
    {
        $this->requireMembership($request, $project);
        abort_unless($project->created_by === $request->user()->id, 403);
        $task->update($this->taskDetails($request, $project));

        return response()->json(['task' => $task->load('assignee:id,name')]);
    }

    public function destroy(Request $request, Project $project, Task $task): JsonResponse
    {
        $this->requireMembership($request, $project);
        abort_unless($project->created_by === $request->user()->id, 403);

        $task->delete();

        return response()->json(['deleted' => true]);
    }

    private function taskDetails(Request $request, Project $project): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:10000'],
            'assignee_id' => ['required', 'integer', Rule::exists('memberships', 'user_id')
                ->where('project_id', $project->id)],
        ], ['assignee_id.exists' => 'Choose a member of this project.']);
    }

    public function update(Request $request, Project $project, Task $task): JsonResponse
    {
        $this->requireMembership($request, $project);
        abort_unless($task->assignee_id === $request->user()->id, 403);

        $data = $request->validate([
            'status' => ['required', Rule::in(['todo', 'progress', 'review', 'done'])],
        ]);
        $task->update($data);

        return response()->json(['task' => $task->load('assignee:id,name')]);
    }

    public function syncGitHubIssue(Request $request, Project $project, Task $task, GitHubIssueSync $issues): JsonResponse
    {
        $this->requireMembership($request, $project);
        abort_unless($project->created_by === $request->user()->id, 403);

        return response()->json(['task' => $issues->sync($project, $task)->load('assignee:id,name')]);
    }

    private function requireMembership(Request $request, Project $project): void
    {
        abort_unless($project->members()->whereKey($request->user()->id)->exists(), 403);
    }
}
