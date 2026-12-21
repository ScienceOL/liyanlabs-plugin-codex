//go:build windows

package process

import (
	"os/exec"
	"sync"
	"syscall"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

type Guard struct {
	mu     sync.Mutex
	job    windows.Handle
	pid    int
	closed bool
}

func PrepareCommand(command *exec.Cmd) {
	if command == nil {
		return
	}
	if command.SysProcAttr == nil {
		command.SysProcAttr = &syscall.SysProcAttr{}
	}
	command.SysProcAttr.HideWindow = true
	command.SysProcAttr.CreationFlags |= windows.CREATE_NEW_PROCESS_GROUP | windows.CREATE_NO_WINDOW
}

func Attach(command *exec.Cmd) (*Guard, error) {
	if command == nil || command.Process == nil {
		return &Guard{}, nil
	}
	jobHandle, err := windows.CreateJobObject(nil, nil)
	if err != nil {
		return &Guard{pid: command.Process.Pid}, err
	}
	limitInfo := windows.JOBOBJECT_EXTENDED_LIMIT_INFORMATION{
		BasicLimitInformation: windows.JOBOBJECT_BASIC_LIMIT_INFORMATION{
			LimitFlags: windows.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
		},
	}
	_, err = windows.SetInformationJobObject(
		jobHandle,
		windows.JobObjectExtendedLimitInformation,
		uintptr(unsafe.Pointer(&limitInfo)),
		uint32(unsafe.Sizeof(limitInfo)),
	)
	if err != nil {
		_ = windows.CloseHandle(jobHandle)
		return &Guard{pid: command.Process.Pid}, err
	}
	procHandle, err := windows.OpenProcess(
		windows.PROCESS_SET_QUOTA|windows.PROCESS_TERMINATE,
		false,
		uint32(command.Process.Pid),
	)
	if err != nil {
		_ = windows.CloseHandle(jobHandle)
		return &Guard{pid: command.Process.Pid}, err
	}
	defer windows.CloseHandle(procHandle)
	if err := windows.AssignProcessToJobObject(jobHandle, procHandle); err != nil {
		_ = windows.CloseHandle(jobHandle)
		return &Guard{pid: command.Process.Pid}, err
	}
	return &Guard{job: jobHandle, pid: command.Process.Pid}, nil
}

func (guard *Guard) Terminate(grace time.Duration) error {
	if guard == nil {
		return nil
	}
	guard.mu.Lock()
	if guard.closed {
		guard.mu.Unlock()
		return nil
	}
	guard.closed = true
	jobHandle := guard.job
	guard.job = 0
	pid := guard.pid
	guard.mu.Unlock()

	if jobHandle != 0 {
		_ = windows.TerminateJobObject(jobHandle, 1)
		return windows.CloseHandle(jobHandle)
	}
	if pid > 0 {
		if procHandle, err := windows.OpenProcess(windows.PROCESS_TERMINATE, false, uint32(pid)); err == nil {
			_ = windows.TerminateProcess(procHandle, 1)
			_ = windows.CloseHandle(procHandle)
		}
	}
	return nil
}

func (guard *Guard) Close() error {
	return guard.Terminate(150 * time.Millisecond)
}
