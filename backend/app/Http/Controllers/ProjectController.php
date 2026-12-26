<?php

namespace App\Http\Controllers;

use App\Models\Project;
use App\Services\GitHubActivity;
use App\Services\GitHubIssueSync;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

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
        abort_unless($project->members()->whereKey($userId)->exists(), 403);

        return response()->json([
            'project' => $project->makeVisible('github_url'),
            'github_issues_configured' => $project->github_issue_repository !== null
                && $project->github_issue_repository === GitHubIssueSync::repository($project->github_url)
                && $project->getRawOriginal('github_issue_token') !== null,
            'members' => $project->members()->orderBy('name')->get(['users.id', 'users.name', 'users.username'])
                ->makeHidden('pivot'),
            'suggestions' => $project->created_by === $userId
                ? $project->taskSuggestions()->latest('id')->get()
                : [],
        ]);
    }

    public function connectGitHub(Request $request, Project $project)
    {
        $userId = $request->user()->id;
        abort_unless($userId === $project->created_by && $project->members()->whereKey($userId)->exists(), 403);

        $data = $request->validate([
            'github_url' => ['required', 'string', 'max:255'],
            'github_token' => ['required', 'string', 'max:255', 'regex:/\Agithub_pat_[A-Za-z0-9_]+\z/'],
        ], ['github_token.regex' => 'Enter a fine-grained GitHub token beginning with github_pat_.']);
        $repository = GitHubIssueSync::repository($data['github_url']);
        if (! $repository) {
            throw ValidationException::withMessages(['github_url' => 'Enter a GitHub repository URL such as https://github.com/owner/repo.']);
        }

        $project->forceFill([
            'github_url' => $data['github_url'],
            'github_issue_repository' => $repository,
            'github_issue_token' => $data['github_token'],
        ])->save();

        return response()->json([
            'project' => $project->makeVisible('github_url'),
            'github_issues_configured' => true,
        ]);
    }
}
