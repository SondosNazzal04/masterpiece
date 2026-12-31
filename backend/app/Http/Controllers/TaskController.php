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

        return response()->json($this->boardData($project, $request->user()->id, $issues));
    }

    public function board(Request $request, GitHubIssueSync $issues): JsonResponse
    {
        $user = $request->user();
        $projects = $user->projects()->with([
            'members' => fn ($query) => $query->orderBy('name')->select('users.id', 'users.name'),
            'tasks' => fn ($query) => $query->with('assignee:id,name')->latest('id'),
        ])->get();
        $boards = $projects->mapWithKeys(fn (Project $project) => [
            $project->id => $this->boardData($project, $user->id, $issues),
        ]);

        return response()->json(['boards' => (object) $boards->all()])
            ->header('Cache-Control', 'private, no-store');
    }

    private function boardData(Project $project, int $userId, GitHubIssueSync $issues): array
    {
        $members = $project->relationLoaded('members')
            ? $project->members : $project->members()->orderBy('name')->get(['users.id', 'users.name']);
        $tasks = $project->relationLoaded('tasks')
            ? $project->tasks : $project->tasks()->with('assignee:id,name')->latest('id')->get();

        return [
            'members' => $members->makeHidden('pivot'),
            'tasks' => $tasks,
            'github_issue_configured' => $project->created_by === $userId && $issues->configured($project),
        ];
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
        $task->update($this->taskDetails($request, $project, allowUnassigned: true));

        return response()->json(['task' => $task->load('assignee:id,name')]);
    }

    public function destroy(Request $request, Project $project, Task $task): JsonResponse
    {
        $this->requireMembership($request, $project);
        abort_unless($project->created_by === $request->user()->id, 403);

        $task->delete();

        return response()->json(['deleted' => true]);
    }

    private function taskDetails(Request $request, Project $project, bool $allowUnassigned = false): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:10000'],
            'assignee_id' => [$allowUnassigned ? 'nullable' : 'required', 'integer', Rule::exists('memberships', 'user_id')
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
