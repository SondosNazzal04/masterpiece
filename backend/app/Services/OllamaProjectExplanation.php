<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

class OllamaProjectExplanation
{
    public function explain(array $facts): ?string
    {
        $endpoint = rtrim((string) config('services.ollama.url'), '/');
        $model = (string) config('services.ollama.model');
        if ($endpoint === '' || $model === '') {
            return null;
        }

        try {
            $response = Http::acceptJson()->withoutRedirecting()->connectTimeout(2)->timeout(65)
                ->post($endpoint.'/api/generate', [
                    'model' => $model,
                    'system' => 'Help a student team lead interpret these project metrics. Use only the supplied facts. Briefly explain the flagged risks and suggest one practical next action. If there are no flags, say so. Do not invent dates, people, or work. Use at most three short sentences in plain text.',
                    'prompt' => json_encode($facts, JSON_THROW_ON_ERROR),
                    'stream' => false,
                    'think' => false,
                    'options' => ['temperature' => 0.2, 'num_predict' => 90, 'num_ctx' => 2048],
                ]);
        } catch (ConnectionException) {
            return null;
        }

        $explanation = $response->successful() ? $response->json('response') : null;

        return is_string($explanation) && trim($explanation) !== '' ? trim($explanation) : null;
    }
}
