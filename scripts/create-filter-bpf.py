import errno
import pyseccomp as seccomp

# Default allow so build tools, compilers, and interpreters run normally
f = seccomp.SyscallFilter(defaction=seccomp.ALLOW)

blocked_syscalls = [
    # Namespace & container escape vectors
    "unshare",
    "setns",
    "mount",
    "umount2",
    "pivot_root",
    # Debugging & cross-process memory access
    "ptrace",
    "process_vm_readv",
    "process_vm_writev",
    "kcmp",
    # Kernel modules, kexec & raw I/O
    "init_module",
    "finit_module",
    "delete_module",
    "kexec_load",
    "kexec_file_load",
    "ioperm",
    "iopl",
    # Exploit primitives & tracing
    "bpf",
    "perf_event_open",
    "userfaultfd",
    # Keyrings, time & system state
    "keyctl",
    "add_key",
    "request_key",
    "reboot",
    "settimeofday",
    "clock_settime",
    "swapon",
    "swapoff",
    "quotactl",
]

for syscall in blocked_syscalls:
    try:
        f.add_rule(seccomp.ERRNO(errno.EPERM), syscall)
    except Exception:
        # Ignore syscalls not present on the host architecture (e.g., x86_64 vs arm64)
        pass

# Block clone() specifically if it attempts to create a new user namespace (CLONE_NEWUSER = 0x10000000)
CLONE_NEWUSER = 0x10000000
f.add_rule(
    seccomp.ERRNO(errno.EPERM),
    "clone",
    seccomp.Arg(0, seccomp.MASKED_EQ, CLONE_NEWUSER, CLONE_NEWUSER),
)

with open("../src/tools/restrictedProcess/filter.bpf", "wb") as out:
    f.export_bpf(out)
