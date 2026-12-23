"""Print a review patch for explicit repository-relative files, without staging."""
import argparse
import os
from pathlib import Path
import subprocess
import sys

os.environ.update(GIT_OPTIONAL_LOCKS='0', GIT_LITERAL_PATHSPECS='1')


def git(*args, allowed=(0,)):
    result = subprocess.run(['git', *args], stdout=subprocess.PIPE)
    if result.returncode not in allowed:
        raise SystemExit('Git failed. No review patch produced.')
    return result.stdout


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('base', help='commit immediately before the task')
parser.add_argument('files', nargs='+', help='individual changed files, including both sides of renames')
args = parser.parse_args()
if git('rev-parse', '--show-prefix').strip():
    parser.error('run from the repository root')
base = git('rev-parse', '--verify', '--end-of-options', args.base + '^{commit}').strip().decode()
options = ['diff', '--no-ext-diff', '--no-textconv', '--no-color', '--no-renames']
patches = []
for name in dict.fromkeys(args.files):
    path = Path(name)
    if path.is_absolute() or '..' in path.parts or not path.parts:
        parser.error(f'expected a repository-relative file: {name}')
    if any(p.is_symlink() for p in path.parents) or path.is_symlink():
        parser.error(f'review symlinks separately: {name}')
    if path.exists() and not path.is_file():
        parser.error(f'expected an individual file: {name}')
    if git('ls-files', '--others', '--exclude-standard', '-z', '--', name):
        patch = git(*options, '--no-index', '--', '/dev/null', name, allowed=(1,))
        if git('ls-tree', '-z', base, '--', name):
            parser.error(f'index deletion with a replacement file: inspect {name} separately')
    else:
        patch = git(*options, base, '--', name)
    if not patch:
        parser.error(f'no change found for {name} (check base, spelling and ignored files)')
    patches.append(patch)
    print('Included:', name, file=sys.stderr)
sys.stdout.buffer.writelines(patches)
