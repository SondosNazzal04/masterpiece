<?php

namespace App\Http\Controllers;

use App\Services\GitHubIssueSync;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AccountGitHubController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $repositories = $user->createdProjects()->whereNotNull('github_url')->orderBy('name')
            ->get(['id', 'name', 'github_url'])->map(fn ($project) => [
                'id' => $project->id,
                'name' => $project->name,
                'repository' => GitHubIssueSync::repository($project->github_url),
            ])->filter(fn (array $project) => $project['repository'] !== null)->values();

        return response()->json([
            'tokens' => $user->githubIssueTokens()->latest('id')->get(['id', 'label', 'scope']),
            'legacy_token_saved' => $user->getRawOriginal('github_issue_token') !== null,
            'repositories' => $repositories,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'label' => ['required', 'string', 'max:80'],
            'project_id' => ['nullable', 'integer', 'min:1'],
            'github_owner' => ['required_without:project_id', 'nullable', 'string',
                'regex:/\A[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?\z/i'],
            'github_token' => ['required', 'string', 'max:255', 'regex:/\Agithub_pat_[A-Za-z0-9_]+\z/'],
        ], [
            'github_owner.regex' => 'Enter a GitHub username or organization name.',
            'github_token.regex' => 'Enter a fine-grained GitHub token beginning with github_pat_.',
        ]);

        $user = $request->user();
        if (isset($data['project_id'])) {
            $url = $user->createdProjects()->whereKey($data['project_id'])->value('github_url');
            $scope = GitHubIssueSync::repository($url);
            if (! $scope) {
                throw ValidationException::withMessages(['project_id' => 'Choose a project you lead with a saved GitHub repository.']);
            }
        } else {
            $scope = strtolower($data['github_owner']);
        }

        try {
            $token = $user->githubIssueTokens()->create([
                'label' => $data['label'],
                'scope' => $scope,
                'token' => $data['github_token'],
            ]);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['scope' => 'There is already a token for this scope. Remove it to save a replacement.']);
        }

        return response()->json(['token' => $token, 'github' => $user->githubIssueSetup()], 201);
    }

    public function destroy(Request $request, int $token): JsonResponse
    {
        $user = $request->user();
        $user->githubIssueTokens()->findOrFail($token)->delete();

        return response()->json(['removed_id' => $token, 'github' => $user->githubIssueSetup()]);
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'action' => ['required', Rule::in(['save', 'skip', 'remove'])],
            'github_token' => ['exclude_unless:action,save', 'required', 'string', 'max:255', 'regex:/\Agithub_pat_[A-Za-z0-9_]+\z/'],
        ], ['github_token.regex' => 'Enter a fine-grained GitHub token beginning with github_pat_.']);

        $user = $request->user();
        match ($data['action']) {
            'save' => $user->github_issue_token = $data['github_token'],
            'remove' => $user->github_issue_token = null,
            'skip' => null,
        };
        $user->github_setup_skipped = $data['action'] !== 'save';
        $user->save();

        return response()->json(['github' => $user->githubIssueSetup()]);
    }
}
