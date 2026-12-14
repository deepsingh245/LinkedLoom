/**
 * Untrusted text (web sources, uploaded company context, what a user types into the editor) goes into
 * prompts inside <<<NAME>>> … <<<END NAME>>> blocks. This makes sure that text can't forge our block
 * delimiters or role markers to break out of its block and pose as instructions.
 */
export function escapeBlockText(text: string): string {
    return text
        .replace(/<<<|>>>/g, "‹‹‹")
        .replace(/\[(SYSTEM|INSTRUCTIONS?|ARTICLE|ASSISTANT|COMPANY_CONTEXT|USER_INPUT)[^\]]*\]/gi, "(removed marker)");
}
