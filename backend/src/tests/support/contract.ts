import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv from 'ajv/dist/2020';
import addFormats from 'ajv-formats';

const file = join(__dirname, '../../../contracts/garage-events.schema.json');
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const validate = ajv.compile(JSON.parse(readFileSync(file, 'utf8')));

/** Lista o que a mensagem tem de diferente do combinado com os outros sistemas. */
export const contractErrors = (envelope: unknown) => (validate(envelope) ? [] : validate.errors);
