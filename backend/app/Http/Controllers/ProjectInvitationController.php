<?php

namespace App\Http\Controllers;

use App\Models\Project;
use App\Models\ProjectInvitation;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ProjectInvitationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $invitations = $request->user()->receivedInvitations()
            ->where('status', 'pending')
            ->where(fn ($query) => $query->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->with(['project:id,name,description', 'inviter:id,name'])
            ->latest('id')->get(['id', 'project_id', 'invited_by']);

        return response()->json(['invitations' => $invitations]);
    }

    public function store(Request $request, Project $project): JsonResponse
    {
        $leader = $request->user();
        abort_unless($project->created_by === $leader->id && $project->members()->whereKey($leader->id)->exists(), 403);
        $data = $request->validate(['identifier' => ['required', 'string', 'max:255']]);
        $identifier = $data['identifier'];
        $accounts = User::where('status', 'active')->where(fn ($query) => $query
            ->where('email', $identifier)->orWhere('username', $identifier))->take(2)->get(['id']);

        if ($accounts->count() !== 1) {
            throw ValidationException::withMessages(['identifier' => 'Enter the email or username of one active TeamFlow account.']);
        }

        $invitee = $accounts->sole();
        $invitation = DB::transaction(function () use ($project, $leader, $invitee) {
            $project = Project::lockForUpdate()->findOrFail($project->id);
            abort_unless($project->created_by === $leader->id && $project->members()->whereKey($leader->id)->exists(), 403);
            if ($project->members()->whereKey($invitee->id)->exists()) {
                throw ValidationException::withMessages(['identifier' => 'This account is already a project member.']);
            }

            $pending = $project->invitations()->where('user_id', $invitee->id)->where('status', 'pending')
                ->where(fn ($query) => $query->whereNull('expires_at')->orWhere('expires_at', '>', now()))->first();

            return $pending ?? $project->invitations()->create([
                'invited_by' => $leader->id,
                'user_id' => $invitee->id,
                'type' => 'username',
            ]);
        });

        return response()->json(['message' => $invitation->wasRecentlyCreated
            ? 'Project invitation sent.'
            : 'A pending invitation already exists.'], $invitation->wasRecentlyCreated ? 201 : 200);
    }

    public function update(Request $request, ProjectInvitation $invitation): JsonResponse
    {
        abort_unless($invitation->user_id === $request->user()->id, 403);
        $data = $request->validate(['decision' => ['required', Rule::in(['accept', 'decline'])]]);
        $accept = $data['decision'] === 'accept';
        $status = $accept ? 'confirmed' : 'rejected';

        $project = DB::transaction(function () use ($invitation, $status, $accept) {
            $project = Project::lockForUpdate()->findOrFail($invitation->project_id);
            $invitation = ProjectInvitation::lockForUpdate()->findOrFail($invitation->id);
            if ($invitation->status === $status) {
                return $accept ? $project : null;
            }

            abort_unless($invitation->status === 'pending' && ! $invitation->expires_at?->isPast(),
                409, 'This invitation is no longer pending.');

            if ($accept) {
                $project->members()->syncWithoutDetaching([$invitation->user_id]);
            }
            $invitation->update(['status' => $status, 'accepted_at' => $accept ? now() : null]);

            return $accept ? $project : null;
        });

        return response()->json(['project' => $project]);
    }
}
