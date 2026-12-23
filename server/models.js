// Which AI models may work here. Until the owner switches this rule off in Settings, models made by
// companies in China are turned away, and so are models built on one. That follows the University of Florida's policy on language models from countries of
// concern (https://it.ufl.edu/rc/documentation/policies/), which also covers Russia, and goes a step
// further by counting models that are built on one.
// An agent says which model it runs on. The studio cannot look inside the agent's app to check.
const BLOCKED = [
  [/kimi|moonshot/, 'Moonshot AI'], [/deep-?seek|r1-1776/, 'DeepSeek'], [/qwen|qwq|qvq|tongyi|\bqoder/, 'Alibaba'], [/\b(chat)?glm|zhipu|\bz\.?-?ai\b|codegeex|cogv/, 'Z.ai'],
  [/minimax|hailuo/, 'MiniMax'], [/doubao|skylark|bytedance|\bseed-?(oss|coder|\d)|\btrae\b/, 'ByteDance'], [/ernie|baidu/, 'Baidu'], [/hunyuan|tencent/, 'Tencent'],
  [/\byi-(\d|large|lightning|coder|vl)|\b01-ai\b/, '01.AI'], [/stepfun|\bstep-\d/, 'StepFun'], [/\bmimo\b/, 'Xiaomi'], [/longcat/, 'Meituan'], [/inclusionai|\b(ling|ring)-(\d|lite|flash|mini|max)/, 'Ant Group'],
  [/\bkat-(coder|dev)|kwai/, 'Kuaishou'], [/pangu/, 'Huawei'], [/internlm|intern-?(vl|s\d)/, 'Shanghai AI Laboratory'], [/baichuan/, 'Baichuan'], [/minicpm/, 'OpenBMB'], [/sense(chat|nova)/, 'SenseTime'], [/iflytek|xinghuo/, 'iFlytek'], [/skywork/, 'Skywork'],
  [/gigachat/, 'Sber'], [/yandex/, 'Yandex'],
];
const BUILT_ON = [
  [/composer/, 'Cursor', 'Composer is built on Kimi, by its maker’s own account (https://cursor.com/blog/composer-2-5).'],
  [/\bswe-?\d/, 'Cognition', 'The SWE models are built on Kimi or on a base their maker does not name (https://cognition.com/blog/swe-2).'],
];
const KNOWN = [
  [/claude|\b(opus|sonnet|haiku|fable)\b/, 'Anthropic'], [/\bgpt|codex|\bo[134]\b/, 'OpenAI'], [/gemini|gemma/, 'Google'], [/grok/, 'xAI'], [/llama/, 'Meta'], [/mi[sx]tral|codestral|devstral|magistral|ministral/, 'Mistral AI'],
  [/\bphi-?\d|\bmai-/, 'Microsoft'], [/\bnova[- ](pro|lite|micro|premier|\d)/, 'Amazon'], [/\bcommand[- ](r|a)\b|cohere/, 'Cohere'], [/granite/, 'IBM'], [/\bolmo/, 'Ai2'],
];
const match = (list, name) => list.find(([pattern]) => pattern.test(name)) ?? [];

// Gives { maker }, and { blocked: why } when the rule turns it away. No maker means nobody here knows
// the model and the owner should look.
export function judge(said) {
  const name = String(said ?? '').toLowerCase().replace(/[\s_]+/g, '-');
  if (/^(auto|default|unknown|best)?$/.test(name)) return { blocked: 'Name the exact model. A setting such as Auto can switch to a model that is not allowed here.' };
  const [, by] = match(BLOCKED, name), [, seller, why] = match(BUILT_ON, name);
  if (by) return { maker: by, blocked: `${said} is made by ${by}.` };
  if (why) return { maker: seller, blocked: why };
  return { maker: match(KNOWN, name)[1] };
}
