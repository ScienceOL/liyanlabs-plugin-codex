//go:build !windows

package process

import (
	"os/exec"
	"sync"
	"syscall"
	"time"
)

type Guard struct {
	mu     sync.Mutex
	pgid   int
	closed bool
}

func PrepareCommand(command *exec.Cmd) {
	if command == nil {
		return
	}
	if command.SysProcAttr == nil {
		command.SysProcAttr = &syscall.SysProcAttr{}
	}
	command.SysProcAttr.Setpgid = true
}

func Attach(command *exec.Cmd) (*Guard, error) {
	if command == nil || command.Process == nil {
		return &Guard{}, nil
	}
	pgid, err := syscall.Getpgid(command.Process.Pid)
	if err != nil {
		pgid = command.Process.Pid
	}
	return &Guard{pgid: pgid}, nil
}

func (guard *Guard) Terminate(grace time.Duration) error {
	if guard == nil {
		return nil
	}
	guard.mu.Lock()
	if guard.closed || guard.pgid <= 0 {
		guard.closed = true
		guard.mu.Unlock()
		return nil
	}
	pgid := guard.pgid
	guard.closed = true
	guard.mu.Unlock()

	_ = syscall.Kill(-pgid, syscall.SIGTERM)
	if grace > 0 {
		deadline := time.Now().Add(grace)
		for time.Now().Before(deadline) {
			if err := syscall.Kill(-pgid, 0); err != nil {
				return nil
			}
			time.Sleep(25 * time.Millisecond)
		}
	}
	_ = syscall.Kill(-pgid, syscall.SIGKILL)
	return nil
}

func (guard *Guard) Close() error {
	return guard.Terminate(150 * time.Millisecond)
}
