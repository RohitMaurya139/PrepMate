
import { initializeApp } from "firebase/app";
import {getAuth, GoogleAuthProvider} from "firebase/auth"
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_APIKEY,
   authDomain: "fresherai-eef46.firebaseapp.com",
  projectId: "fresherai-eef46",
  storageBucket: "fresherai-eef46.firebasestorage.app",
  messagingSenderId: "760338350311",
  appId: "1:760338350311:web:1f82971148955b6c11a242"
};


const app = initializeApp(firebaseConfig);

const auth = getAuth(app)

const provider = new GoogleAuthProvider()

export {auth , provider}