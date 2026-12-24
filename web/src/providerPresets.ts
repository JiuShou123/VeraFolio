export const providerPresets = [
  {
    zh: 'Google Gemini', en: 'Google Gemini', model: 'gemini-3.8-flash',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai',
    docs: 'https://ai.google.dev/gemini-api/docs/openai',
  },
  {
    zh: 'Anthropic Claude', en: 'Anthropic Claude', model: 'claude-haiku-5-5',
    url: 'https://api.anthropic.com/v1',
    docs: 'https://platform.claude.com/docs/en/models/overview',
  },
  {
    zh: 'OpenAI GPT', en: 'OpenAI GPT', model: 'gpt-4.1-mini',
    url: 'https://api.openai.com/v1',
    docs: 'https://platform.openai.com/docs/api-reference/chat/create',
  },
  {
    zh: 'Kimi · 月之暗面', en: 'Kimi · Moonshot', model: 'kimi-k3.1-pro',
    url: 'https://api.moonshot.cn/v1',
    docs: 'https://platform.kimi.com/docs/guide/kimi-k3-1-pro-quickstart',
  },
  {
    zh: '豆包 · 火山方舟', en: 'Doubao · Ark', model: 'doubao-seed-2-2-turbo-261215',
    url: 'https://ark.cn-beijing.volces.com/api/v3',
    docs: 'https://www.volcengine.com/docs/82379/1298459',
  },
  {
    zh: '通义千问 · 北京', en: 'Qwen · Beijing', model: 'qwen-plus',
    url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    docs: 'https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope',
  },
  {
    zh: '智谱 GLM', en: 'Zhipu GLM', model: 'glm-4.7-flash',
    url: 'https://open.bigmodel.cn/api/paas/v4',
    docs: 'https://docs.bigmodel.cn/cn/guide/develop/openai/introduction',
  },
  {
    zh: 'DeepSeek', en: 'DeepSeek', model: 'deepseek-flash',
    url: 'https://api.deepseek.com',
    docs: 'https://api-docs.deepseek.com/',
  },
  {
    zh: 'OpenRouter', en: 'OpenRouter', model: 'openai/gpt-4.1-mini',
    url: 'https://openrouter.ai/api/v1',
    docs: 'https://openrouter.ai/docs/quickstart',
  },
  {
    zh: 'Ollama · 本机', en: 'Ollama · Local', model: 'qwen3:8b',
    url: 'http://localhost:11434/v1',
    docs: 'https://docs.ollama.com/api/openai-compatibility',
  },
]

export function presetFor(address: string) {
  const endpoint = address.trim().replace(/\/+$/, '')
  return providerPresets.find(p => p.url === endpoint)
}

export const setupGuide = 'https://github.com/Koala-No/VeraFolio/blob/main/docs/setup.md'
