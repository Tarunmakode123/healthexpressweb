import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const sourceDirectory = fileURLToPath(new URL('../dist/', import.meta.url));
const outputDirectoryArgument = process.argv[2];
const serviceBatchCount = 3;
const batchCount = serviceBatchCount + 1;

if (!outputDirectoryArgument) {
  throw new Error('Provide an output directory for the FTP deployment batches.');
}

const outputDirectory = resolve(outputDirectoryArgument);
const outputRelativeToSource = relative(sourceDirectory, outputDirectory);
if (
  outputRelativeToSource === '' ||
  (!outputRelativeToSource.startsWith(`..${sep}`) && outputRelativeToSource !== '..')
) {
  throw new Error('The FTP batch output directory must be outside dist/.');
}

const batchDirectories = Array.from({ length: batchCount }, (_, index) =>
  resolve(outputDirectory, `batch-${index}`)
);

await mkdir(dirname(outputDirectory), { recursive: true });
await mkdir(outputDirectory);
for (const batchDirectory of batchDirectories) {
  await mkdir(batchDirectory);
}

async function collectFiles(directory, files = []) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const entryPath = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      await collectFiles(entryPath, files);
    } else if (entry.isFile()) {
      files.push(entryPath);
    } else {
      throw new Error(`Unsupported build output entry: ${entryPath}`);
    }
  }

  return files;
}

function getBatchIndex(relativePath) {
  const segments = relativePath.split('/');
  if (segments[0] !== 'services' || segments.length < 3) {
    return 0;
  }

  const routeHash = createHash('sha256').update(segments[1]).digest().readUInt32BE(0);
  return 1 + (routeHash % serviceBatchCount);
}

const batchFileCounts = Array(batchCount).fill(0);
for (const sourcePath of await collectFiles(sourceDirectory)) {
  const relativePath = relative(sourceDirectory, sourcePath).split(sep).join('/');
  const batchIndex = getBatchIndex(relativePath);
  const destinationPath = resolve(batchDirectories[batchIndex], relativePath);

  await mkdir(dirname(destinationPath), { recursive: true });
  await copyFile(sourcePath, destinationPath);
  batchFileCounts[batchIndex] += 1;
}

console.log(`Prepared ${batchCount} FTP deployment batches.`);
for (const [index, fileCount] of batchFileCounts.entries()) {
  console.log(`Batch ${index}: ${fileCount} files.`);
}
