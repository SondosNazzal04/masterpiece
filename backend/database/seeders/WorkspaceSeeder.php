<?php

namespace Database\Seeders;

use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class WorkspaceSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            throw new RuntimeException('The starter workspace can only be loaded in a local or test database.');
        }

        $data = require __DIR__.'/data/workspace.php';
        $people = $data['people'];
        $projects = $data['projects'];
        $existing = User::whereIn('email', array_column($people, 'email'))
            ->orWhereIn('username', array_keys($people))->get()->keyBy('username');

        if ($existing->isNotEmpty()) {
            $workspaceExists = collect($people)->every(
                fn (array $person, string $username) => $existing->get($username)?->email === $person['email'],
            ) && collect($projects)->every(fn (array $project) => Project::where('name', $project['name'])
                ->where('created_by', $existing->get($project['leader'])->id)->exists());

            if (! $workspaceExists) {
                throw new RuntimeException('A starter account identifier is already in use. Existing records were preserved.');
            }

            $this->command?->info('The starter workspace is already loaded.');

            return;
        }

        $password = getenv('TEAMFLOW_WORKSPACE_PASSWORD') ?: $this->command?->secret('Password for the new local student accounts');
        if (! is_string($password) || strlen($password) < 8) {
            throw new RuntimeException('Enter a password of at least eight characters for the local student accounts.');
        }

        $now = now();
        DB::transaction(function () use ($people, $projects, $password, $now) {
            $accounts = [];
            foreach ($people as $username => $person) {
                $account = new User([
                    'name' => $person['name'],
                    'email' => $person['email'],
                    'username' => $username,
                    'password' => $password,
                    'role' => 'user',
                    'status' => 'active',
                ]);
                $account->created_at = $now->copy()->subDays($person['joined_days_ago']);
                $account->updated_at = $account->created_at;
                $account->save();
                $accounts[$username] = $account;
            }

            foreach ($projects as $entry) {
                $project = new Project([
                    'name' => $entry['name'],
                    'description' => $entry['description'],
                    'created_by' => $accounts[$entry['leader']]->id,
                    'deadline' => $now->copy()->addDays($entry['days_until_due']),
                ]);
                $project->created_at = $now->copy()->subDays($entry['created_days_ago']);
                $project->updated_at = $project->created_at;
                $project->save();

                $memberIds = array_map(fn (string $username) => $accounts[$username]->id, $entry['members']);
                $project->members()->attach($memberIds, ['joined_at' => $project->created_at]);

                foreach ($entry['tasks'] as [$title, $description, $owner, $status, $priority, $difficulty, $daysUntilDue, $checklist, $blocker]) {
                    $task = new Task([
                        'title' => $title,
                        'description' => $description,
                        'assignee_id' => $owner === null ? null : $accounts[$owner]->id,
                        'status' => $status,
                        'priority' => $priority,
                        'difficulty' => $difficulty,
                        'due_date' => $now->copy()->addDays($daysUntilDue),
                    ]);
                    $task->created_at = $project->created_at;
                    $project->tasks()->save($task);
                    $task->checklistItems()->create([
                        'text' => $checklist,
                        'is_done' => $status === 'done',
                    ]);

                    if ($blocker !== null) {
                        $task->blockers()->create([
                            'description' => $blocker,
                            'reported_by' => $task->assignee_id,
                        ]);
                    }
                }
            }
        });

        $this->command?->info('Created '.count($people).' student accounts and '.count($projects).' projects with tasks.');
    }
}
