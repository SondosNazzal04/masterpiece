<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

class GitHubActivity
{
    public static function repository(string $url): ?array
    {
        if (! preg_match('~\Ahttps://github\.com/([a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?)/([a-z0-9_.-]{1,100})/?\z~i', $url, $matches)) {
            return null;
        }

        $name = preg_replace('/\.git$/i', '', $matches[2]);

        return $name !== '' && ! in_array($name, ['.', '..'], true) ? [$matches[1], $name] : null;
    }

    public function forUrl(?string $url): array
    {
        $repository = self::repository($url ?? '');

        return $repository ? $this->forRepository(...$repository) : [
            'state' => 'unconfigured',
            'message' => 'This project needs a public GitHub repository URL.',
        ];
    }

    public function forRepository(string $owner, string $repo): array
    {
        $cacheKey = 'teamflow:github:commit-review:'.strtolower("{$owner}/{$repo}");
        if ($cached = Cache::get($cacheKey)) {
            return $cached;
        }

        $endpoint = "/repos/{$owner}/{$repo}/commits";
        $response = $this->get($endpoint, ['per_page' => 10], timeout: 10);

        if ($response?->status() === 409) {
            return ['state' => 'empty', 'message' => 'This repository has no commits yet.'];
        }

        if ($response?->status() === 429 || ($response?->status() === 403 && $response->header('X-RateLimit-Remaining') === '0')) {
            return ['state' => 'unavailable', 'message' => 'GitHub rate limit reached. Try again later.'];
        }

        $recent = $response?->successful() ? $response->json() : null;
        if (! is_array($recent) || ! array_is_list($recent)) {
            return ['state' => 'unavailable', 'message' => 'GitHub activity is unavailable. Check that the repository is public and the URL is current.'];
        }

        $commits = [];
        $inspected = 0;
        foreach (array_slice($recent, 0, 10) as $index => $entry) {
            $sha = data_get($entry, 'sha');
            if (! is_string($sha) || ! preg_match('/\A[0-9a-f]{40}\z/i', $sha)) {
                continue;
            }

            $subject = trim(strtok((string) data_get($entry, 'commit.message', ''), "\r\n") ?: '');
            $conventional = preg_match('/\A[a-z][a-z0-9-]*(?:\([^()]+\))?!?: (\S.*)\z/i', $subject, $parts) === 1;
            $files = null;
            if ($index < 3) {
                $detail = $this->get("{$endpoint}/{$sha}");
                if ($detail?->successful() && is_array($detail->json('files'))) {
                    $files = collect($detail->json('files'))->pluck('filename')->filter(
                        fn ($filename) => is_string($filename) && $this->potentiallySensitive($filename)
                    )->values()->all();
                    $inspected++;
                }
            }

            $commits[] = [
                'sha' => $sha,
                'url' => "https://github.com/{$owner}/{$repo}/commit/{$sha}",
                'subject' => $subject,
                'author' => data_get($entry, 'commit.author.name'),
                'date' => data_get($entry, 'commit.author.date'),
                'vague' => $this->isVague($conventional ? $parts[1] : $subject),
                'conventional' => $conventional,
                'potential_sensitive_files' => $files,
            ];
        }

        if ($commits === []) {
            return ['state' => 'empty', 'message' => 'This repository has no commits to display.'];
        }

        $result = ['state' => 'available', 'commits' => $commits, 'filenames_checked' => $inspected];
        Cache::put($cacheKey, $result, now()->addMinutes(10));

        return $result;
    }

    private function get(string $path, array $query = [], int $timeout = 4): ?Response
    {
        try {
            return Http::baseUrl('https://api.github.com')->accept('application/vnd.github+json')
                ->withHeaders(['User-Agent' => 'TeamFlow-Admin', 'X-GitHub-Api-Version' => '2026-03-10'])
                ->withoutRedirecting()->connectTimeout(min(4, $timeout))->timeout($timeout)->get($path, $query);
        } catch (ConnectionException) {
            return null;
        }
    }

    private function isVague(string $subject): bool
    {
        $normalized = strtolower(trim($subject, " \t.!"));

        return strlen($normalized) < 5 || in_array($normalized, [
            'update', 'updates', 'fixes', 'changes', 'stuff', 'wip', 'fixed bug', 'minor changes', 'final update',
        ], true);
    }

    private function potentiallySensitive(string $filename): bool
    {
        $name = strtolower(basename($filename));
        if (preg_match('/\.(example|sample|template|dist)$/', $name)) {
            return false;
        }

        return (bool) preg_match('/^(\.env(?:\..+)?|id_(rsa|ed25519)|credentials\.json|secrets\.json)$|\.(pem|key|pfx|p12)$/', $name);
    }
}
