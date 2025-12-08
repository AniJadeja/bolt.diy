import type { LoaderFunction } from '@remix-run/node';
import { json } from '@remix-run/node';
import { LLMManager } from '~/lib/modules/llm/manager';

interface ConfiguredProvider {
  name: string;
  isConfigured: boolean;
  configMethod: 'environment' | 'none';
}

interface ConfiguredProvidersResponse {
  providers: ConfiguredProvider[];
}

/**
 * API endpoint that detects which providers are configured via environment variables
 * This helps filter providers to only show those with valid API keys
 */
export const loader: LoaderFunction = async ({ context }) => {
  try {
    const llmManager = LLMManager.getInstance(context?.cloudflare?.env as any);
    const allProviders = llmManager.getAllProviders();
    const configuredProviders: ConfiguredProvider[] = [];

    // Check each provider for API key configuration
    for (const provider of allProviders) {
      let isConfigured = false;
      let configMethod: 'environment' | 'none' = 'none';

      const config = provider.config;

      // Check if API key environment variable is set
      if (config.apiTokenKey) {
        const apiTokenEnvVar = config.apiTokenKey;
        const envApiToken =
          (context?.cloudflare?.env as Record<string, any>)?.[apiTokenEnvVar] ||
          process.env[apiTokenEnvVar] ||
          llmManager.env[apiTokenEnvVar];

        // Only consider configured if API key is set and not a placeholder
        const isValidApiToken =
          envApiToken &&
          typeof envApiToken === 'string' &&
          envApiToken.trim().length > 0 &&
          !envApiToken.includes('your_') && // Filter out placeholder values
          !envApiToken.includes('_here') &&
          envApiToken.length > 10; // API keys are typically longer than 10 chars

        if (isValidApiToken) {
          isConfigured = true;
          configMethod = 'environment';
        }
      }

      // Check if base URL is set (for local providers like Ollama)
      if (config.baseUrlKey && !isConfigured) {
        const baseUrlEnvVar = config.baseUrlKey;
        const envBaseUrl =
          (context?.cloudflare?.env as Record<string, any>)?.[baseUrlEnvVar] ||
          process.env[baseUrlEnvVar] ||
          llmManager.env[baseUrlEnvVar];

        const isValidEnvValue =
          envBaseUrl &&
          typeof envBaseUrl === 'string' &&
          envBaseUrl.trim().length > 0 &&
          !envBaseUrl.includes('your_') &&
          !envBaseUrl.includes('_here') &&
          envBaseUrl.startsWith('http');

        if (isValidEnvValue) {
          isConfigured = true;
          configMethod = 'environment';
        }
      }

      configuredProviders.push({
        name: provider.name,
        isConfigured,
        configMethod,
      });
    }

    return json<ConfiguredProvidersResponse>({
      providers: configuredProviders,
    });
  } catch (error) {
    console.error('Error detecting configured providers:', error);

    // Return empty providers on error
    return json<ConfiguredProvidersResponse>({
      providers: [],
    });
  }
};
