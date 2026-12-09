import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from tests.test_flow import test_full_phd_admission_workflow

if __name__ == "__main__":
    print("=" * 60)
    print("RUNNING PHD ADMISSION SYSTEM END-TO-END TEST SUITE")
    print("=" * 60)
    try:
        test_full_phd_admission_workflow()
        print("SUCCESS: All PhD Admission System workflow tests PASSED cleanly!")
    except Exception as e:
        print(f"TEST FAILED: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
