const argon2 = require('argon2');

async function hashPlaintext(plaintext) {
  if (typeof plaintext !== 'string' || plaintext.length === 0) {
    throw new Error('plaintext must be a non-empty string');
  }

  return argon2.hash(plaintext, {
    type: argon2.argon2id,
    memoryCost: 2 ** 16,
    timeCost: 3,
    parallelism: 1,
  });
}

async function verifyPlaintextAgainstHash(plaintext, hashText) {
  if (typeof plaintext !== 'string' || plaintext.length === 0) {
    throw new Error('plaintext must be a non-empty string');
  }

  if (typeof hashText !== 'string' || hashText.length === 0) {
    throw new Error('hashText must be a non-empty string');
  }

  return argon2.verify(hashText, plaintext);
}

// Supply the plaintext on stdin, without a trailing newline. Do not pass secrets as arguments.
(async () => {
  const [command = 'hash', hashText, ...extra] = process.argv.slice(2);
  if (extra.length || !['hash', 'verify'].includes(command) ||
      (command === 'verify' && !hashText) || (command === 'hash' && hashText)) {
    throw new Error('Usage: generate-hash.js [hash | verify <encoded-hash>], plaintext on stdin');
  }
  if (process.stdin.isTTY) throw new Error('Supply plaintext through stdin using a secure input mechanism');
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const plaintext = Buffer.concat(chunks).toString('utf8');
  if (command === 'verify') {
    const match = await verifyPlaintextAgainstHash(plaintext, hashText);
    console.log(match);
    if (!match) process.exitCode = 1;
  } else {
    console.log(await hashPlaintext(plaintext));
  }
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
