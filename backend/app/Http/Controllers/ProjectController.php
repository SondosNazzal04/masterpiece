<?php

namespace App\Http\Controllers;

use App\Models\Project;
use App\Services\GitHubActivity;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ProjectController extends Controller
{
    public function index(Request $request)
    {
        $projects = $request->user()->projects;

        return response()->json([
            'projects' => $projects
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'description' => 'nullable|string|max:10000',
            'deadline' => 'nullable|date',
            'github_url' => ['nullable', 'string', 'max:255', function ($attribute, $value, $fail) {
                if (GitHubActivity::repository($value) === null) {
                    $fail('Enter a GitHub repository URL such as https://github.com/owner/repo.');
                }
            }],
        ]);

        $project = DB::transaction(function () use ($request, $validated) {
            $project = Project::create([
                ...$validated,
                'created_by' => $request->user()->id,
            ]);

            $project->members()->attach($request->user()->id, [
                'joined_at' => now()
            ]);

            return $project;
        });

        return response()->json([
            'message' => 'Project created successfully',
            'project' => $project->makeVisible('github_url')
        ], 201);
    }

    public function show(Request $request, Project $project)
    {
        $userId = $request->user()->id;
        $this->requireMembership($request, $project);

        return response()->json([
            'project' => $project->makeVisible('github_url'),
            'members' => $project->members()->orderBy('name')->get(['users.id', 'users.name', 'users.username', 'users.skills_profile'])
                ->map(fn ($member) => [...$member->only(['id', 'name', 'username']),
                    'skills' => array_slice($member->skills_profile['skills'] ?? [], 0, 3),
                ]),
            'suggestions' => $project->created_by === $userId
                ? $project->taskSuggestions()->latest('id')->get()
                : [],
        ]);
    }

    public function github(Request $request, Project $project, GitHubActivity $activity): JsonResponse
    {
        $this->requireMembership($request, $project);

        return response()->json($activity->forUrl($project->github_url));
    }

    private function requireMembership(Request $request, Project $project): void
    {
        abort_unless($project->members()->whereKey($request->user()->id)->exists(), 403);
    }
}
