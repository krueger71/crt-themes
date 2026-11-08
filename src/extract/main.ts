// Runs inside the VS Code extension host (started by runner.ts) and writes
// the live workbench color schema to src/colorKeys.txt, skipping keys the
// schema marks as deprecated.
import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';

interface SchemaProperty {
    description?: string;
    markdownDescription?: string;
    deprecationMessage?: string;
    markdownDeprecationMessage?: string;
    oneOf?: SchemaProperty[];
    $ref?: string;
}

// VS Code's registerColor() nests a deprecation inside the first oneOf branch
// rather than at the top of the property, and the schema service then factors
// repeated branches out into $defs. Looking only at the top level finds nothing
// at all, so this has to walk the branches and follow the references.
function isDeprecated(prop: SchemaProperty, defs: Record<string, SchemaProperty>): boolean {
    const resolve = (p: SchemaProperty) => p.$ref ? defs[p.$ref.split('/').pop()!] ?? p : p;
    const self = resolve(prop);
    return [self, ...(self.oneOf ?? []).map(resolve)]
        .some(p => p.deprecationMessage || p.markdownDeprecationMessage);
}

export async function run(): Promise<void> {
    const uri = vscode.Uri.parse('vscode://schemas/workbench-colors');
    const doc = await vscode.workspace.openTextDocument(uri);
    const schema = JSON.parse(doc.getText());
    const props: Record<string, SchemaProperty> = schema.properties ?? {};

    const all = Object.keys(props).sort();
    const defs: Record<string, SchemaProperty> = schema.$defs ?? {};
    const keys = all.filter(k => !isDeprecated(props[k], defs));
    const deprecated = all.length - keys.length;

    const lines = keys.map(key => {
        const desc = (props[key].description ?? props[key].markdownDescription ?? '').replace(/\s+/g, ' ');
        return `${key.padEnd(60)} // ${desc}`;
    });

    const content = [
        `// VS Code workbench color tokens — ${keys.length} keys (${deprecated} deprecated keys skipped)`,
        `// VS Code ${vscode.version}, generated ${new Date().toISOString()} by \`npm run extract-color-keys\``,
        '',
        ...lines,
        '',
    ].join('\n');

    const out = path.resolve(__dirname, '../../src/colorKeys.txt');
    fs.writeFileSync(out, content);
    console.log(`Wrote ${keys.length} keys (VS Code ${vscode.version}, ${deprecated} deprecated skipped) to ${out}`);
}
