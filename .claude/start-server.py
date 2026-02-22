"""Launcher: changes CWD to server/ then imports and runs enhanced_server"""
import os
import sys
import importlib.util

server_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'server')
os.chdir(server_dir)
sys.path.insert(0, server_dir)

# Load as module with __name__ == '__main__' so app.run() executes
spec = importlib.util.spec_from_file_location("__main__", os.path.join(server_dir, "enhanced_server.py"))
mod = importlib.util.module_from_spec(spec)
mod.__name__ = "__main__"
spec.loader.exec_module(mod)
