<?php

namespace App\Http\Controllers;

use App\Models\Project;
use App\Models\TaskSuggestion;
use App\Services\GitHubIssueSync;
use App\Services\OllamaTaskSuggestions;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class TaskSuggestionController extends Controller
{
    public function store(Request $request, Project $project, OllamaTaskSuggestions $ollama): JsonResponse
    {
        $this->requireLeader($request, $project);
        $description = trim((string) $project->description);
        abort_if($description === '', 422, 'The project needs a description before AI can suggest tasks.');

        set_time_limit(115);
        $drafts = $ollama->suggest($description, $project->tasks()->latest('id')->limit(20)->pluck('title')->all());
        abort_if($drafts === null, 503, 'AI suggestions are unavailable. Check that Ollama and the configured model are running, then retry.');

        $suggestions = DB::transaction(function () use ($request, $project, $drafts) {
            $project = Project::lockForUpdate()->findOrFail($project->id);
            $this->requireLeader($request, $project);

            $seen = $project->tasks()->pluck('title')->concat($project->taskSuggestions()->pluck('title'))
                ->map(fn (string $title) => $this->titleKey($title))->flip();
            foreach ($drafts as $draft) {
                $title = trim($draft['title']);
                $key = $this->titleKey($title);
                if (! $seen->has($key)) {
                    $project->taskSuggestions()->create(['title' => $title, 'description' => trim($draft['description'])]);
                    $seen->put($key, true);
                }
            }

            return $project->taskSuggestions()->latest('id')->get();
        });

        return response()->json(['suggestions' => $suggestions]);
    }

    public function update(Request $request, Project $project, TaskSuggestion $taskSuggestion, GitHubIssueSync $issues): JsonResponse
    {
        $this->requireLeader($request, $project);
        $data = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:200'],
            'description' => ['sometimes', 'nullable', 'string', 'max:10000'],
            'decision' => ['required', Rule::in(['approve', 'decline'])],
            'assignee_id' => ['exclude_unless:decision,approve', 'nullable', 'integer',
                Rule::exists('memberships', 'user_id')->where('project_id', $project->id)],
        ], ['assignee_id.exists' => 'Choose a member of this project.']);
        $status = $data['decision'] === 'approve' ? 'approved' : 'declined';

        [$suggestion, $created] = DB::transaction(function () use ($request, $project, $taskSuggestion, $data, $status, $issues) {
            $project = Project::lockForUpdate()->findOrFail($project->id);
            $this->requireLeader($request, $project);
            $suggestion = $project->taskSuggestions()->lockForUpdate()->findOrFail($taskSuggestion->id);
            if ($suggestion->status === $status) {
                return [$suggestion, null];
            }

            abort_unless($suggestion->status === 'pending', 409, 'This suggestion was already reviewed.');
            if ($status === 'approved') {
                $suggestion->title = $data['title'] ?? $suggestion->title;
                if (array_key_exists('description', $data)) {
                    $suggestion->description = $data['description'] ?? '';
                }
            }
            $task = $status === 'approved' ? $issues->createTask($project, [
                'title' => $suggestion->title,
                'description' => $suggestion->description,
                'assignee_id' => $data['assignee_id'] ?? null,
            ]) : null;
            $suggestion->update(['status' => $status, 'task_id' => $task?->id]);

            return [$suggestion, $task];
        });

        $task = null;
        if ($created) {
            $task = $issues->sync($project, $created)->load('assignee:id,name');
        } elseif ($suggestion->task_id) {
            $task = $project->tasks()->with('assignee:id,name')->find($suggestion->task_id);
        }

        return response()->json(['suggestion' => $suggestion, 'task' => $task]);
    }

    private function requireLeader(Request $request, Project $project): void
    {
        $userId = $request->user()->id;
        abort_unless($project->created_by === $userId && $project->members()->whereKey($userId)->exists(), 403);
    }

    private function titleKey(string $title): string
    {
        return mb_strtolower(trim(preg_replace('/\s+/u', ' ', $title)));
    }
}
