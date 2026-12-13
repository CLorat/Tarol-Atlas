// A command's label as the model's Actions menu names it (tarol-components' rule): its message in the model's texts, else
// its name in words. Used by the buttons that run one command for a row (D-52, D-53).
import { humanize, text } from '@clorat/tarol-components';
import { en as modelTexts } from './tarol/messages';

/** `assignComponentHost` → "Assign component host"; `setSystemRecoveryObjectives` → "Set recovery objectives". */
export const commandLabel = (request: string): string =>
    text(modelTexts, [`command.${request.charAt(0).toUpperCase()}${request.slice(1)}`], humanize(request));
