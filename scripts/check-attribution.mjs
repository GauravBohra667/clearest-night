/** Lists who made every commit, and fails if any mentions an AI tool. */
import { execFileSync } from 'node:child_process'

const log = execFileSync('git', ['log', '--all', '--format=%h%x1f%an <%ae>%x1f%cn <%ce>%x1f%B%x1e'], { encoding: 'utf8' })
const commits = log.split('\x1e').map((c) => c.trim()).filter(Boolean).map((c) => c.split('\x1f'))
const suspect = /claude|anthropic|co-authored-by|generated (with|by)|🤖/i
const found = commits.filter((fields) => fields.some((field) => suspect.test(field)))

console.log(`Commits checked: ${commits.length}`)
console.log(`People: ${[...new Set(commits.flatMap(([, author, committer]) => [author, committer]))].join(', ')}`)
for (const [hash, author, , message] of found) console.log(`PROBLEM ${hash} ${author}: ${message.split('\n')[0]}`)
console.log(found.length === 0 ? 'No attribution found.' : `${found.length} commits need fixing.`)
process.exitCode = found.length === 0 ? 0 : 1
