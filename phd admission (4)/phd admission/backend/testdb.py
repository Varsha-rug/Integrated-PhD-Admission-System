from database.connection import client, db

try:
    client.admin.command("ping")

    result = db.test.insert_one({
        "message": "PTU PhD Admission System database connected",
        "test": True
    })

    print("MongoDB Atlas connection successful!")
    print("Database:", db.name)
    print("Inserted document ID:", result.inserted_id)

except Exception as e:
    print("MongoDB connection failed!")
    print("Error:", e)