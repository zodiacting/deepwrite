import { createHash } from "node:crypto";
import {
  BUILTIN_AGENT_SYSTEM_PROMPTS,
  PROMPT_LOCALES,
  type BuiltinAgentPromptKey,
  type PromptLocale
} from "@maomaoxiezuo/contracts";
import { nativeLocale } from "./native-i18n";

/**
 * SHA-256 of earlier built-in prompts (trimmed, LF line endings). A saved
 * prompt that still equals one of them was never customized, so it is served
 * as the current built-in prompt of the app language.
 */
const LEGACY_PROMPT_FINGERPRINTS: Readonly<
  Record<BuiltinAgentPromptKey, readonly string[]>
> = {
  short: [
    "267d15fa2cadd0556153e1a0a0c90ae0ca7004cdc58c7540884919499c516451",
    "713f1ce5fa88004b01ad0b27b5965a5d290420415d907d5f8adac812795b0431",
    "2866ce85d698ffc0d0ca831ef0e38b7e9d9fa66e74db5038cc4fcea9736fc830",
    "d6e17ecc2b98c3325689c4fcf1b6a3cb9336850e0db4bc6596016e8b125796b8",
    "0b7d2dedbb4de7adad7f9fec3f5c073fb4b116a1179dd3d996172233b7538014",
    "4864960b05d0c787bce8881abff7892f1c3ac70a162f8fd2e486868115cb7fdf",
    "69d37bf674e747a3b4e4ff773c72c7235aa5d20512d34c281cbdc830b23a3bc5",
    "c1808853c2703691a23669b06408cbe0e8154abed72b8faeb21f353500d09f22",
    "a1f196321699fb899d53c6f1f85963b7fc982a418afe87e5be46b590f4cbea77",
    "7119b4b576e072d4e9e75ff4dd717dcdaabe2d72d00a2bab588cd6be887205a0",
    "b415bcc4eac87f0e674bf74efe6526a0b6e096fa3c81b127ec9003e4f9c8b847",
    "13481f2749eba2a49177ff3f392e4d60b38c968b0126f22dc19b0135f9c3011b",
    "e317372682022a5f4a0e0bcb85cac0cbc7812a2c6700635e837bee9ab4422251",
    "76346e91e4a0fa915e5758d0bec102bda8b698a1eaae4131095f394dc4b8225f",
    "d06ad79db94adf43359724cb30a7ca04c6badd48e0c5bf2a375ab5c506dfe799",
    "1a90447f0eb819f4e02d32c8758f8ec1b1e9c1fe62928fc1eb504f4171f194c4",
    "b4fd44f58fb69483346e26fbcbce93f8389f4ee72c8cc064a8fffc6b8d4c13d4",
    "2046f51899e76380ac5cb5c6291e81b37056bffeae0a410ef673474191047dd2",
    "9d257e7cb167dbaf54675176ec3bf7a0201e548a20e4a4bfd0506c812b058a1d",
    "a0b719ebb4347d282a08d4ba24080db1dc24ba6c031349af4fe52a93fe189a00",
    "53b56ad45a40e9fce28240429568fae4014d6f225d4771ab4ce9ee8a24cdaf74",
    "e724cbffe1f6d25b87b4c329ee51be623614f9f9c535a66ee2bc4a751529749e",
    "94c1565c12fc2217608b31eeeb962800e068d79ec1a9216d9e2e289a32f02631",
    "f7c6ac2676b9de90b435740334fcd181ad005d9663234231244efe317d3e91b8",
    "3d2ebce85fcfd8c09c6d196016421c58c4dac62f824673f8fe5454c99f400efc",
    "23408d53f56d587705b2822d0c0d647981d279ef8a7e0f89a8c2242529e76b7a"
  ],
  script: [
    "0ddd8607a67cf6ae6749e2a4da66ed576932aec4a602e74470f9c603fde7df5d",
    "ebf564725eb876efa8df3e8fb1ff4bbf8b9bade0efd557793b07946fc9fb48cc",
    "de35051ccdbe6233473712b0ecc7ece1202fb6654f7e184709bf0ebe13a2e78d",
    "8e02d1f1c753c22332982728848d44fd5b16312d06a09c8c4334e9290d2edf30",
    "0049e106545239ca52d842481839b43978b80e542d43e6506ac3aa663ffdbbcf",
    "81f915297ee76b3a04a95a74d63948d36c8af34b4efe88aadfa26f7a570ea441",
    "2c7f584d404390d8f0d8fd070b4145daf579774027c47e369bc7cd1dd6bbd35f",
    "15fa57e4b677dc057c44d35fbb61876d690e86cc31d717914e3f0c47ba128a72",
    "5fb9bc0c2252bbc921be45ed04b19a0cf948de9ec8c81ee90aec4b97dce0f687",
    "60f2a27449937b49e55ede466d35b2e5b8ad7cfb986f0534fd6cb314da91cb76"
  ],
  long: [
    "ecf0b96dc0a99be1f4488988f116c57f66f705c96f564f54d964d16b728f951c",
    "92092c1c573754e8fa5de8858ef7886dd49987b33e0564707ed6b2950e46314b",
    "ad58d11d8b114f44d7f236ff3e4764d3e3555f6e9d1bff367669245c8206279d",
    "803b46cdf7f563f2a38bc5cc4e0c967bab5273302ce25a568683f0c79fc41630",
    "03ef7be0abcddbd5f0c9aad6983d38a7554b020efa27664db5fb20dbcda80d1f",
    "d49bc49058b581381ca8c706f7f0136acd45bdf66a17a1293a437ded95605012",
    "c6c9dafc704aee0e59d9074a81ded1b73b35748288d9c6bf17969d750fa1cf62",
    "b0fd1b5e2c6f9b8a49a0ad4faf0233e772346ef3905cea08a68496ac79a3c87c",
    "259e7bd1091b4832c9c8280a2210621919ccff9e3e52d76f3d8dcd4e4f9a846d",
    "3b4661f79513585b453dae7bd7707917f7de2096324a1a16168f65bf421d11f5",
    "a78afa605ae3d39afdd5808786f6926267780a6755037014693510bb2be8cdbb",
    "802dba6e73de2cf5e7828fcd003f3d8f98603843fe0148057a12aed57d7a42d8",
    "e014c80997b1c6028f24e15915e1d9fc175a6894f85180704627b164e7ab6551",
    "7b3e78bd96820dbc0c2de11369d42970370a332dfe2620312c407e7f8c5309bf",
    "16c1c6edc84a965556054bb295a61d27350c887958f767e650f53767e2163067",
    "2a5a7dc4cc7be85ba381197759d56c886afba1b32a0de5110275e0872f3311be",
    "13489b01498540dd78f7946e9df185198443cefa656ac546278e2710c03c213e",
    "b22b910701dfc759a91478529e478503b0fac10100abcc98795e358469b37f06",

    "06f3edf197dbfabf44475dc60feb005dea5ffc873e3759efaad79373e1effdbc",
    "a8d33bf3e356eadf7630570f1a178f5e880635be825ca417d5e3c1937d8fc118",
    "4e2a9bd7f06a45f7b7cc837dcd9a4cce97d9e96a89a9f29bbe226b9db1aad4a1",
    "b1403dad09b4dafbd6bfbc68674af0979e2e46529bfdce891c14241a76822f15",
    "b6d23ebea26c14b46e97f6904870d34999d2d59b7649dcf8238b2e0541d8b2a5",
    "5ad6cbfd869ab435833ae2525056d78c6ebc09bff7366676df2712753b1f9641",
    "62e0634292335bbf23b1a8df165b0ebe067480ddab7293dfe7cddf237444e830",
    "e6578392b82557e7a6c792704318ccc1f1be6f276a6094351b253c00d5df9445",
    "2bce5325e2be36175f03c48f296b16fc81d5967735bf6b78e23af879bc3ffbf1",
    "b498b8338cce61c11dc5a85c20df5923ea65c5bf34a384bf1b091c0c4feacbf0",
    "d07b0eea16b386ca8a491ca6c186dc4f6b106917567505059bca2aa4ac645f94",
    "7066ae344cb507107c0f57f6f2c12e231384c77262d345d539ef5adebd8d20bd",
    "44b5b9e327aa3744fe8c6c62911cafacd43d0e34f523a5bcbd331259ddd8acc8",
    "fe0ec988e7a22de507ba48c7e3bc983bf6eee3ea3a2451ddcbf01fd2fb00c7ec",
    "e4a277edc68139e180d503920e619b77c5aea34930bf49a855e695a043897df3",
    "4d6a685f422ad46c4cda2412d85dbe23569478d4477943a72bcaedf0c19b4a6b"
  ],
  material: [
    "7c6afbc347a8741ce34b20fcb60e4995732e8e489d60e1b341cda277339d38e1",
    "927455f3b9ae499d725cb61b50b454801b6899df7b49371f4c49be0a10e7a7d2",
    "1167d9285b09a60639c1b51fe0ef3f5cf76a6c6a6671767c49ce3e15d07091b0",
    "7bcf29619a7dd425bf7edb6ca97c5dc604e202e5db033db31c08fd90049d0ee9"
  ],
  skill: [
    "4beba04d325caf6a8e361d16510d643f877a1ba2b1f94957fa106270d3ba19af",
    "8d72db2925c8f9db76c29f34fae1fbaa1e1a56919814326cf1977eaec4401c65",
    "bef3e68810b916c8f7efeaaca28e838dcc74c9e4dcb400cf67507d364f673a8f",
    "0b98a7fd0061fbef2533293cfb84d4a48ab8babb0ac89a2aaab7a7ac8cf544d0"
  ]
};

export function promptFingerprint(text: string): string {
  return createHash("sha256")
    .update(text.replace(/\r\n/g, "\n").trim())
    .digest("hex");
}

const knownFingerprints = new Map<BuiltinAgentPromptKey, ReadonlySet<string>>();

function builtinFingerprints(key: BuiltinAgentPromptKey): ReadonlySet<string> {
  let known = knownFingerprints.get(key);
  if (!known) {
    known = new Set([
      ...LEGACY_PROMPT_FINGERPRINTS[key],
      ...PROMPT_LOCALES.map((locale) =>
        promptFingerprint(BUILTIN_AGENT_SYSTEM_PROMPTS[key][locale])
      )
    ]);
    knownFingerprints.set(key, known);
  }
  return known;
}

/** True when a saved prompt is any language or past version of the built-in one. */
export function isBuiltinAgentSystemPrompt(
  key: BuiltinAgentPromptKey,
  text: string
): boolean {
  return builtinFingerprints(key).has(promptFingerprint(text));
}

/** The built-in prompt for the app's current language (or the given one). */
export function builtinAgentPromptFor(
  key: BuiltinAgentPromptKey,
  locale: PromptLocale = nativeLocale()
): string {
  return BUILTIN_AGENT_SYSTEM_PROMPTS[key][locale];
}

/**
 * Customized prompts are kept as written; built-in ones follow the language
 * setting ("auto" follows the system), so switching it takes effect at once.
 */
export function localizeAgentSystemPrompt(
  key: BuiltinAgentPromptKey,
  text: string | undefined,
  locale: PromptLocale = nativeLocale()
): string {
  return text === undefined || isBuiltinAgentSystemPrompt(key, text)
    ? builtinAgentPromptFor(key, locale)
    : text;
}
