<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\JsonResponse;

class AdoptionController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $week = today()->subDays(6);
        $students = User::where('role', 'user');
        $free = (clone $students)->whereDoesntHave('subscriptions', fn ($grant) => $grant->current());
        $githubParticipation = fn ($query) => $query
            ->whereHas('projects', fn ($project) => $project->whereNotNull('github_url'))
            ->orWhereHas('createdProjects', fn ($project) => $project->whereNotNull('github_url'));

        return response()->json([
            'total_projects' => Project::count(),
            'github_projects' => Project::whereNotNull('github_url')->count(),
            'active_project_work' => Project::whereHas('tasks', fn ($query) => $query->where('updated_at', '>=', $week))->count(),
            'student_accounts' => (clone $students)->count(),
            'students_in_projects' => (clone $students)->where(fn ($query) => $query->has('projects')->orHas('createdProjects'))->count(),
            'students_in_github_projects' => $students->where($githubParticipation)->count(),
            'free_students_in_github_projects' => (clone $free)->where($githubParticipation)->count(),
            'free_students_with_recent_tasks' => $free->whereIn('id', Task::query()->where('updated_at', '>=', $week)->select('assignee_id'))->count(),
            'tasks_created_this_week' => Task::where('created_at', '>=', $week)->count(),
        ]);
    }
}
