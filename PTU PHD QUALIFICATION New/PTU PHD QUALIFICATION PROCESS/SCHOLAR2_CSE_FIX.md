# Scholar2 CSE Fix Summary

## Problem
Seed data inconsistency: scholar2 department was 'IT' in users table but 'CSE' in scholars table.

## Solution
Updated backend/db.js line 164:
- Changed: `('scholar2', 'ptu123', 'scholar', 'IT', 'Priya Singh')`  
- To: `('scholar2', 'ptu123', 'scholar', 'CSE', 'Priya Singh')`

Now both tables are consistent with CSE department.

## How It Works
1. Scholar2 uploads with dept=CSE
2. assignGuideUsername('scholar2', 'CSE', null) returns 'supervisor_cse_2'
3. Saved to database: guide_username = 'supervisor_cse_2'
4. Supervisor_cse_2 fetches scholars
5. Scholar2 appears in list because:
   - Computed guide = assignGuideUsername('scholar2', 'CSE', ...) = 'supervisor_cse_2'
   - Matches supervisor username
   
## Testing
1. Delete backend/database.db
2. Start server: npm start
3. Login scholar2, select CSE in upload
4. Verify DB: SELECT username, department, guide_username FROM scholars WHERE username='scholar2'
5. Expected: scholar2 | CSE | supervisor_cse_2
6. Login supervisor_cse_2
7. Verify scholar2 appears in Step 7 scholar list

## Files Changed
- backend/db.js (line 164): scholar2 department IT → CSE
- backend/test_flow.js: Created test script

Status: ✅ Ready for testing
