"""Offline checks for Linux cron. No credentials or network access required."""
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import monitor


class MonitorTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.addCleanup(os.chdir, os.getcwd())
        os.chdir(tmp.name)
        self.addCleanup(os.umask, os.umask(0o077))

    def test_gap(self):
        state = dict(active={}, queue=[], checked=1000)
        monitor.advance(state, {'server': None}, 2000)
        self.assertTrue(state['queue'][0]['gap'])
        monitor.advance(state, {'server': None}, 2300)
        self.assertEqual(len(state['queue']), 1)

    def test_backup(self):
        now = 1800000000
        self.assertTrue(monitor.backup_problem(now))
        Path('.last').write_text(str(now))
        self.assertFalse(monitor.backup_problem(now + 14 * 86400))
        self.assertTrue(monitor.backup_problem(now + 16 * 86400))
        Path('.backup-failed').touch()
        self.assertTrue(monitor.backup_problem(now))

    @patch('monitor.probe', return_value=True)
    @patch('monitor.shutil.disk_usage')
    def test_thresholds(self, usage, probe):
        usage.return_value.total = 100
        for used, active, expected in [(84, {}, None), (85, {}, 85),
                                       (80, {'disk': 1}, 80), (79, {'disk': 1}, None)]:
            usage.return_value.used = used
            self.assertEqual(monitor.checks(active, 1)['disk'], expected)
        probe.return_value = False
        self.assertEqual(monitor.checks({}, 1)['server'], 1)

    def test_durable_outage(self):
        Path('.current').write_text('test')
        with patch.object(monitor, 'ROOT', Path.cwd()), patch.dict(os.environ), \
             patch.object(monitor, 'checks', side_effect=[{'server': x} for x in (1, 1, None, None)]), \
             patch.object(monitor, 'command', side_effect=[None, None, None, 'OK']) as send:
            for _ in range(3):
                with self.assertRaises(SystemExit):
                    monitor.main()
            monitor.main()
            batch = [json.loads(call.args[1])[0] for call in send.call_args_list]
            self.assertEqual(len({row['incident'] for row in batch}), 1)
            self.assertIn('ended', batch[-1])
            self.assertEqual(json.loads(monitor.STATE.read_text())['queue'], [])


if __name__ == '__main__':
    unittest.main()
