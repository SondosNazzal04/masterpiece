<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ContentReport;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class UserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],
            'role' => ['nullable', Rule::in(['user', 'admin'])],
            'status' => ['nullable', Rule::in(['active', 'suspended'])],
            'plan' => ['nullable', Rule::in(['free', 'premium'])],
        ]);

        $users = User::query()->select(['id', 'name', 'username', 'email', 'role', 'status', 'created_at'])
            ->withCount(['projects', 'createdProjects'])
            ->withExists(['subscriptions as has_premium' => fn ($query) => $query->current()])
            ->when($filters['search'] ?? null, fn ($query, $search) => $query->where(fn ($names) => $names
                ->whereLike('name', "%{$search}%")
                ->orWhereLike('username', "%{$search}%")
                ->orWhereLike('email', "%{$search}%")))
            ->when($filters['role'] ?? null, fn ($query, $role) => $query->where('role', $role))
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when(($filters['plan'] ?? null) === 'premium', fn ($query) => $query->where('role', 'user')->whereHas('subscriptions', fn ($grant) => $grant->current()))
            ->when(($filters['plan'] ?? null) === 'free', fn ($query) => $query->where('role', 'user')->whereDoesntHave('subscriptions', fn ($grant) => $grant->current()))
            ->orderBy('name')->orderBy('id')
            ->paginate(20);

        return response()->json($users);
    }

    public function show(User $user): JsonResponse
    {
        $user->load([
            'createdProjects:id,name,status,created_by,github_url',
            'projects:id,name,status,github_url',
        ]);
        $repositories = $user->createdProjects->concat($user->projects)->unique('id')
            ->filter(fn ($project) => $project->github_url)->map(fn ($project) => [
                'id' => $project->id, 'name' => $project->name, 'url' => $project->github_url,
            ])->values();
        $tasks = Task::where('assignee_id', $user->id);

        return response()->json([
            'user' => $user,
            'repositories' => $repositories,
            'premium' => $user->subscriptions()->current()->with('plan:id,code,name')->first(),
            'reports' => ContentReport::where('subject_user_id', $user->id)->orWhere('reported_by', $user->id)
                ->latest()->orderByDesc('id')->limit(10)->get(['id', 'reported_by', 'subject_user_id', 'target_type', 'status', 'created_at']),
            'usage' => [
                'assigned_tasks' => (clone $tasks)->count(),
                'completed_assigned_tasks' => (clone $tasks)->where('status', 'done')->count(),
                'latest_assigned_task_update' => $tasks->max('updated_at'),
            ],
        ]);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $attributes = $request->validate(['status' => ['required', Rule::in(['active', 'suspended'])]]);

        if ($user->role !== 'user') {
            throw ValidationException::withMessages(['status' => 'Only regular user accounts can be changed here.']);
        }

        $user->update($attributes);

        return $this->show($user);
    }
}
