const API_URL = "";

// test connection
async function connectTest(){
    try{
        const res = await fetch(`${API_URL}/api/test`);
        const data = await res.json();
        console.log("Connected:", data);
    }catch(err){
        console.error("Backend not connected");
    }
}

connectTest();
