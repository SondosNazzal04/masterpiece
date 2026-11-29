<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Membership;
use App\Models\Project;
use App\Models\User;
use App\Services\GitHubActivity;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ProjectController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', Rule::in(['active', 'ended'])],
            'github' => ['nullable', Rule::in(['linked', 'unlinked'])],
        ]);

        $projects = Project::query()->withProgress()->with('leader:id,name')->withCount('members')->withMax('tasks', 'updated_at')
            ->when(isset($filters['search']), fn ($query) => $query->whereLike('name', "%{$filters['search']}%"))
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when(isset($filters['github']), fn ($query) => $query->whereNull('github_url', not: $filters['github'] === 'linked'))
            ->latest()->orderByDesc('id')->paginate(20)
            ->through(fn (Project $project) => $project->setAttribute('github_connected', $project->github_url !== null));

        return response()->json($projects);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validateProject($request);
        $project = DB::transaction(function () use ($data) {
            $project = Project::create($data);
            $project->members()->attach($project->created_by, ['joined_at' => now()]);

            return $project;
        });

        return $this->details($project, 201);
    }

    public function show(Project $project): JsonResponse
    {
        return $this->details($project);
    }

    public function update(Request $request, Project $project): JsonResponse
    {
        $data = $this->validateProject($request, $project);
        DB::transaction(function () use ($project, $data) {
            $project->update($data);
            if (isset($data['created_by'])) {
                $this->attachMember($project, $data['created_by']);
            }
        });

        return $this->details($project);
    }

    public function addMember(Project $project, User $user): JsonResponse
    {
        $this->attachMember($project, $user->id);

        return $this->details($project);
    }

    public function destroy(Project $project): Response
    {
        $project->delete();

        return response()->noContent();
    }

    private function details(Project $project, int $status = 200): JsonResponse
    {
        $details = Project::query()->withProgress()->withMax('tasks', 'updated_at')->with(['leader:id,name,username', 'members:id,name,username,status'])
            ->findOrFail($project->id)->makeVisible('github_url');

        return response()->json(['project' => $details], $status);
    }

    private function attachMember(Project $project, int $userId): void
    {
        Membership::firstOrCreate(
            ['project_id' => $project->id, 'user_id' => $userId],
            ['joined_at' => now()],
        );
    }

    private function validateProject(Request $request, ?Project $project = null): array
    {
        $required = $project ? 'sometimes' : 'required';

        $attributes = $request->validate([
            'name' => [$required, 'required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:10000'],
            'deadline' => ['nullable', 'date_format:Y-m-d'],
            'status' => [$required, 'required', Rule::in(['active', 'ended'])],
            'created_by' => [$required, 'required', 'integer', 'exists:users,id'],
            'github_url' => ['nullable', 'string', 'max:255'],
        ]);

        if (isset($attributes['github_url'])) {
            $repository = GitHubActivity::repository($attributes['github_url']);
            if (! $repository) {
                throw ValidationException::withMessages(['github_url' => 'Enter a public GitHub repository URL such as https://github.com/owner/repository.']);
            }
            $attributes['github_url'] = 'https://github.com/'.implode('/', $repository);
        }

        return $attributes;
    }
}
