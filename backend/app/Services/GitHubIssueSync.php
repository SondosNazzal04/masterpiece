<?php

namespace App\Services;

use App\Models\Project;
use App\Models\Task;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class GitHubIssueSync
{
    public static function repository(?string $url): ?string
    {
        $parts = GitHubActivity::repository($url ?? '');

        return $parts ? strtolower(implode('/', $parts)) : null;
    }

    public function createTask(Project $project, array $attributes): Task
    {
        $task = $project->tasks()->make($attributes);
        if (self::repository($project->github_url)) {
            $task->github_issue_error = 'GitHub issue is pending.';
        }
        $task->save();

        return $task;
    }

    public function configured(Project $project): bool
    {
        $repository = self::repository($project->github_url);

        return $repository !== null && $this->tokenFor($project, $repository) !== null;
    }

    public function sync(Project $project, Task $task): Task
    {
        if (! $task->github_issue_error) {
            return $task->refresh();
        }

        Cache::lock("task-github-issue:{$task->id}", 45)->get(function () use ($project, $task) {
            $task->refresh();
            if ($task->github_issue_url || ! $task->github_issue_error) {
                return;
            }

            $project->refresh();
            $repository = $task->github_issue_unconfirmed
                ? $task->github_issue_repository
                : self::repository($project->github_url);
            $token = $repository ? $this->tokenFor($project, $repository) : null;
            if (! $token) {
                $task->github_issue_needs_setup = true;
                $this->recordError($task, 'Add a GitHub token for this repository in Settings, then retry.');

                return;
            }

            if ($task->github_issue_needs_setup) {
                $task->github_issue_needs_setup = false;
                $task->save();
            }

            $client = Http::baseUrl('https://api.github.com')
                ->accept('application/vnd.github+json')
                ->withHeaders(['X-GitHub-Api-Version' => '2026-03-10', 'User-Agent' => 'TeamFlow'])
                ->withToken($token)
                ->withoutRedirecting()
                ->connectTimeout(3)->timeout(8);

            try {
                if ($task->github_issue_unconfirmed) {
                    $this->findExistingIssue($client, $task, $repository);

                    return;
                }

                $this->postIssue($client, $task, $repository);
            } catch (ConnectionException) {
                $this->recordError($task, 'GitHub did not respond. Retry to check for an existing issue.');
            }
        });

        return $task->refresh();
    }

    private function tokenFor(Project $project, string $repository): ?string
    {
        if (self::repository($project->github_url) === $repository) {
            $lead = $project->leader()->first(['id', 'github_issue_token']);
            $owner = explode('/', $repository, 2)[0];
            $tokens = $lead?->githubIssueTokens()->whereIn('scope', [$repository, $owner])
                ->orderByRaw('CASE WHEN scope = ? THEN 0 ELSE 1 END', [$repository])->get(['token']) ?? [];
            foreach ($tokens as $credential) {
                try {
                    $token = $credential->token;
                    if ($token) {
                        return $token;
                    }
                } catch (DecryptException) {
                    continue;
                }
            }

            try {
                $accountToken = $lead?->github_issue_token;
                if ($accountToken) {
                    return $accountToken;
                }
            } catch (DecryptException) {
                // A lead can replace a token encrypted under an old application key in Settings.
            }

            $serverToken = config('services.github_issues.token');
            if (is_string($serverToken) && $serverToken !== ''
                && $project->created_by === config('services.github_issues.lead_id')) {
                return $serverToken;
            }
        }

        // Keep existing project connections usable when their encrypted token is already stored.
        try {
            return $project->github_issue_repository === $repository ? $project->github_issue_token : null;
        } catch (DecryptException) {
            return null;
        }
    }

    private function postIssue(PendingRequest $client, Task $task, string $repository): void
    {
        // Record the attempt before sending it. A timeout can occur after GitHub creates the issue.
        $task->forceFill([
            'github_issue_repository' => $repository,
            'github_issue_key' => (string) Str::uuid(),
            'github_issue_unconfirmed' => true,
            'github_issue_error' => 'GitHub has not confirmed issue creation. Retry to check for an existing issue.',
        ])->save();

        $response = $client->post("/repos/{$repository}/issues", [
            'title' => $task->title,
            'body' => trim((string) $task->description)."\n\n".$this->marker($task),
        ]);

        $number = $response->json('number');
        if ($response->created() && is_int($number) && $number > 0) {
            $this->linkIssue($task, $repository, $number);

            return;
        }

        $error = match ($response->status()) {
            401, 403, 404 => 'GitHub refused access. Check the repository and the token’s Issues write permission.',
            410 => 'GitHub Issues is disabled for this repository.',
            400, 422 => 'GitHub rejected the issue. Check the task and retry.',
            429 => 'GitHub is rate limiting issue creation. Retry later.',
            default => null,
        };
        if ($error) {
            $task->github_issue_unconfirmed = false;
            $this->recordError($task, $error);
        }
    }

    private function findExistingIssue(PendingRequest $client, Task $task, string $repository): void
    {
        for ($page = 1; $page <= 3; $page++) {
            $response = $client->get("/repos/{$repository}/issues", [
                'state' => 'all',
                'sort' => 'created',
                'direction' => 'desc',
                'per_page' => 100,
                'page' => $page,
                'since' => $task->created_at->copy()->utc()->subMinutes(5)->toIso8601String(),
            ]);
            $issues = $response->json();
            if (! $response->successful() || ! is_array($issues) || ! array_is_list($issues)) {
                $this->recordError($task, 'Could not check GitHub for the issue. Check repository access and retry.');

                return;
            }

            foreach ($issues as $issue) {
                $body = $issue['body'] ?? null;
                $number = $issue['number'] ?? null;
                if (! isset($issue['pull_request']) && is_string($body) && str_contains($body, $this->marker($task))
                    && is_int($number) && $number > 0) {
                    $this->linkIssue($task, $repository, $number);

                    return;
                }
            }
            if (count($issues) < 100) {
                break;
            }
        }

        $this->recordError($task, 'GitHub has not confirmed the issue. Check the repository and retry the lookup later.');
    }

    private function marker(Task $task): string
    {
        return "<!-- teamflow-task:{$task->github_issue_key} -->";
    }

    private function recordError(Task $task, string $message): void
    {
        $task->github_issue_error = $message;
        $task->save();
    }

    private function linkIssue(Task $task, string $repository, int $number): void
    {
        $task->forceFill([
            'github_issue_url' => "https://github.com/{$repository}/issues/{$number}",
            'github_issue_error' => null,
            'github_issue_unconfirmed' => false,
        ])->save();
    }
}
