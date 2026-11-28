<?php

namespace App\Console\Commands;

use App\Models\Project;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class LoadDemoData extends Command
{
    protected $signature = 'teamflow:demo';

    protected $description = 'Add a small set of labeled sample records for a local TeamFlow demo';

    public function handle(): int
    {
        if (! app()->environment('local', 'testing')) {
            $this->error('Demo data can only be added in a local installation.');

            return self::FAILURE;
        }

        $projectName = '[Demo] Student Portfolio';
        $people = [
            ['name' => '[Demo] Noor Haddad', 'username' => 'teamflow-demo-noor', 'email' => 'noor@teamflow-demo.test'],
            ['name' => '[Demo] Sami Odeh', 'username' => 'teamflow-demo-sami', 'email' => 'sami@teamflow-demo.test'],
        ];

        try {
            $result = Cache::lock('teamflow:demo-data', 10)->get(fn () => DB::transaction(function () use ($people, $projectName) {
                if (Project::where('name', $projectName)->whereHas('leader', fn ($query) => $query
                    ->where('email', $people[0]['email']))->exists()) {
                    return 'existing';
                }

                if (User::whereIn('email', array_column($people, 'email'))
                    ->orWhereIn('username', array_column($people, 'username'))->exists()) {
                    return 'collision';
                }

                [$leader, $member] = array_map(fn ($person) => User::create([
                    ...$person, 'password' => Str::random(48), 'role' => 'user', 'status' => 'active',
                ]), $people);
                $project = Project::create([
                    'name' => $projectName,
                    'description' => 'Sample project for the TeamFlow admin evaluation.',
                    'created_by' => $leader->id,
                    'deadline' => today()->addDays(4),
                ]);
                $project->members()->attach([$leader->id, $member->id]);
                $project->tasks()->create([
                    'title' => '[Demo] Outline homepage', 'status' => 'done', 'assignee_id' => $leader->id,
                ]);
                $blocked = $project->tasks()->create([
                    'title' => '[Demo] Review navigation', 'status' => 'progress',
                    'priority' => 'high', 'assignee_id' => $member->id, 'due_date' => today()->subDay(),
                ]);
                $blocked->blockers()->create([
                    'description' => '[Demo] Waiting for the team to confirm navigation labels.',
                    'reported_by' => $member->id,
                ]);
                $project->tasks()->create(['title' => '[Demo] Check mobile layout', 'due_date' => today()->addDays(2)]);

                return 'created';
            }));
        } catch (UniqueConstraintViolationException) {
            $result = 'collision';
        }

        if ($result === 'created' || $result === 'existing') {
            $this->info($result === 'created' ? 'Demo records added.' : 'Demo records already exist.');

            return self::SUCCESS;
        }

        $this->warn('Demo account identifiers are already in use or setup is running in another terminal.');

        return self::FAILURE;
    }
}
