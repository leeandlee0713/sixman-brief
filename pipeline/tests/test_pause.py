"""No network or writes to the real archives during these tests."""
import os
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import run_pipeline


class EuropeanPause(unittest.TestCase):
    def run_sources(self, event, source):
        school, euro, domestic = Mock(), Mock(), Mock()
        for adapter in (school, euro, domestic):
            adapter.return_value.run.return_value = []
        modules = {'adapters.kssbf_basketball': Mock(KSSBF=school),
                   'adapters.euro_basketball': Mock(EuroLeagueAPI=euro)}
        with (patch.dict(os.environ, GITHUB_EVENT_NAME=event),
              patch.object(sys, 'argv', ['run_pipeline', '--source', source, '--dry-run']),
              patch.dict(sys.modules, modules),
              patch.dict(run_pipeline.ADAPTERS, {'eu_acb': domestic}, clear=True),
              patch.object(Path, 'write_text'), patch('builtins.print')):
            run_pipeline.main()
        return school, euro, domestic

    def test_scheduled_and_default_runs(self):
        for event, source in [('schedule', 'kssbf'), ('schedule', 'all'),
                              ('workflow_dispatch', 'all'), ('', 'all')]:
            with self.subTest(event=event, source=source):
                school, euro, domestic = self.run_sources(event, source)
                school.return_value.run.assert_called_once()
                euro.assert_not_called()
                domestic.assert_not_called()

    def test_schedule_cannot_force_europe(self):
        for source in ('euroleague', 'euro_domestic', 'euro_basketball'):
            with self.subTest(source=source):
                for adapter in self.run_sources('schedule', source):
                    adapter.assert_not_called()

    def test_explicit_manual_selection(self):
        school, euro, domestic = self.run_sources('workflow_dispatch', 'euroleague')
        self.assertEqual([c.args[0] for c in euro.call_args_list], ['E', 'U'])
        school.assert_not_called()
        domestic.assert_not_called()
