import React, { useState, useEffect, useRef } from "react";
import { ChatClient } from "@azure/communication-chat";
import { AzureCommunicationTokenCredential } from "@azure/communication-common";
import {
  Container,
  Row,
  Col,
  Card,
  CardBody,
  CardTitle,
  Input,
  Button,
  ListGroup,
  ListGroupItem,
  Spinner,
  Alert,
  InputGroup,
  Badge,
} from "reactstrap";

// Función simple para decodificar JWT sin dependencias externas
const parseJwt = (token) => {
  try {
    if (!token || !token.includes(".")) return null;
    const base64Url = token.split(".")[1];
    if (!base64Url) return null;

    let base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    while (base64.length % 4) {
      base64 += "=";
    }

    const jsonPayload = decodeURIComponent(
      window
        .atob(base64)
        .split("")
        .map(function (c) {
          return "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2);
        })
        .join("")
    );
    return JSON.parse(jsonPayload);
  } catch (e) {
    console.warn("Error al decodificar token:", e);
    return null;
  }
};

// --- CONFIGURACIÓN DE USUARIOS PREDEFINIDOS ---
// IMPORTANTE: Reemplaza estos IDs con los IDs reales de tus usuarios (8:acs:...)
const PREDEFINED_USERS = [
  { 
    name: "Diego (Anfitrión)", 
    id: "8:acs:f2321247-a298-4d4a-8f19-7c99e6ee5d16_0000002b-8a75-05a4-f32e-2c482200a770",
    token: "eyJhbGciOiJSUzI1NiIsImtpZCI6IjAxOUQzMTYyMzQ0RTQ4REEwNUU1OUQxMzYwNkYwQkFDRjU4QTQwRUMiLCJ4NXQiOiJBWjB4WWpST1NOb0Y1WjBUWUc4THJQV0tRT3ciLCJ0eXAiOiJKV1QifQ.eyJza3lwZWlkIjoiYWNzOmYyMzIxMjQ3LWEyOTgtNGQ0YS04ZjE5LTdjOTllNmVlNWQxNl8wMDAwMDAyYi04YTc1LTA1YTQtZjMyZS0yYzQ4MjIwMGE3NzAiLCJzY3AiOjE3OTIsImNzaSI6IjE3NjQ4NzIxMTgiLCJleHAiOjE3NjQ5NTg1MTgsInJnbiI6ImFtZXIiLCJhY3NTY29wZSI6ImNoYXQiLCJyZXNvdXJjZUlkIjoiZjIzMjEyNDctYTI5OC00ZDRhLThmMTktN2M5OWU2ZWU1ZDE2IiwicmVzb3VyY2VMb2NhdGlvbiI6InVuaXRlZHN0YXRlcyIsImlhdCI6MTc2NDg3MjExOH0.UdicReZq-0q_xHgpkKatYusOrlEbnpm1Gdc1_P6aKr9FGdkoRgs7_nFfWGR1hGxGcJivBvAVJy2IXmjofjGab4EYAMkmIk4wZ4B9ZNvyIFE33m4sgcoeSYqurjA0siFOnWj2No5kVCiee4hRswQbP_0xzx2iA8aTF0PIZQK7Ubp1fr49Wcly1yP7O2Y87QHSryT0sjbdWsVBwsN3FRhAm3ddTOM0Frzob5YVHcbeCr9deg_YK39HXKg1mYrBaRGj2suDhdpWVFgt0pp0Y28EeppedcUMcJcGpj9kGIa2LYnNr8ehKQTvseDTrBYKJeno3nQUGDdDGaVrnHT-X5yOkg"
  },
  { 
    name: "Invitado 1", 
    id: "8:acs:f2321247-a298-4d4a-8f19-7c99e6ee5d16_0000002b-8a75-95e5-f32e-2c482200a779",
    token: "eyJhbGciOiJSUzI1NiIsImtpZCI6IjAxOUQzMTYyMzQ0RTQ4REEwNUU1OUQxMzYwNkYwQkFDRjU4QTQwRUMiLCJ4NXQiOiJBWjB4WWpST1NOb0Y1WjBUWUc4THJQV0tRT3ciLCJ0eXAiOiJKV1QifQ.eyJza3lwZWlkIjoiYWNzOmYyMzIxMjQ3LWEyOTgtNGQ0YS04ZjE5LTdjOTllNmVlNWQxNl8wMDAwMDAyYi04YTc1LTk1ZTUtZjMyZS0yYzQ4MjIwMGE3NzkiLCJzY3AiOjE3OTIsImNzaSI6IjE3NjQ4NzIxNTUiLCJleHAiOjE3NjQ5NTg1NTUsInJnbiI6ImFtZXIiLCJhY3NTY29wZSI6ImNoYXQiLCJyZXNvdXJjZUlkIjoiZjIzMjEyNDctYTI5OC00ZDRhLThmMTktN2M5OWU2ZWU1ZDE2IiwicmVzb3VyY2VMb2NhdGlvbiI6InVuaXRlZHN0YXRlcyIsImlhdCI6MTc2NDg3MjE1NX0.msCRux9ctxzSQFdYgbTDJs4braGnX5cuN8fUxJ_Mg8ZnqKw0Z-Ycoe65ELipuFTldFPjic-CXGGsQozunOzJj9iBA3q8pO2gFOF98M_TbMEbFLm6d_eKevXgESG9YmyqI9q4NNwb4-Vn4g98xKlvlzeE9YZ6-qhJ2R_o3xNZxaHOIRNNLES0JpGT12juY0cC-7DDHxKFcn7lgYmQabzs_5N-V6a4GP8Gsit8xYIMYZTOC_JqaYARsgOfs8tC42CzS87WREr3acc47MOKKwevgXz7k9Zgpln4kmqQmB8RokHqLnYc2ufAifM_QUS_-nPMzcAVWSnIu_Z1HlzRadHN4w"
  }
];

const Chat = () => {
  const ENDPOINT_URL =
    "https://poc-azure-chat.unitedstates.communication.azure.com";

  // --- Login / Config State ---
  const [token, setToken] = useState("");
  const [displayName, setDisplayName] = useState("Usuario");
  const [myUserId, setMyUserId] = useState("");
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  // --- Chat Data State ---
  const [chatClient, setChatClient] = useState(null);
  const [chatThreadClient, setChatThreadClient] = useState(null);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [activeChatTitle, setActiveChatTitle] = useState("");
  const [messages, setMessages] = useState([]);
  
  // "Contactos" (Simulados como Threads existentes o nuevos usuarios)
  // Estructura: { id: string, name: string, threadId: string | null }
  const [contacts, setContacts] = useState([]);
  
  // Inputs
  const [newMessage, setNewMessage] = useState("");
  const [newContactId, setNewContactId] = useState("");
  const [newContactName, setNewContactName] = useState("");
  
  // Archivos adjuntos
  const [selectedFiles, setSelectedFiles] = useState([]);
  const fileInputRef = useRef(null);

  // Refs para closures en event listeners
  const activeThreadIdRef = useRef(null);
  const messagesRef = useRef([]);

  useEffect(() => {
    activeThreadIdRef.current = activeThreadId;
  }, [activeThreadId]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Decodificar Token
  useEffect(() => {
    if (token) {
      const decoded = parseJwt(token);
      if (decoded) {
        let userId =
          decoded.skid || decoded.skypeid || decoded.sub || decoded.oid;
        if (userId && typeof userId === "string") {
          if (userId.startsWith("acs:") && !userId.startsWith("8:")) {
            userId = `8:${userId}`;
          }
        }
        setMyUserId(userId || "");
      }
    }
  }, [token]);

  // --- Inicialización ---
  const getSenderName = (senderId, defaultName) => {
      if (!senderId) return defaultName || "Desconocido";
      const normId = senderId.replace(/^8:/, '').trim().toLowerCase();
      
      const found = PREDEFINED_USERS.find(u => 
          u.id.replace(/^8:/, '').trim().toLowerCase() === normId
      );
      return found ? found.name : (defaultName || "Desconocido");
  };

  const initChat = async (overrideToken, overrideName) => {
    const tokenToUse = overrideToken || token;
    const nameToUse = overrideName || displayName;

    if (!tokenToUse || !nameToUse) {
      setError("Por favor completa el Token y Nombre.");
      return;
    }
    setIsLoading(true);
    setError("");

    // Derivar ID localmente para asegurar que tenemos el correcto inmediatamente
    let currentUserId = "";
    try {
        const decoded = parseJwt(tokenToUse);
        if (decoded) {
            let uid = decoded.skid || decoded.skypeid || decoded.sub || decoded.oid;
            if (uid && typeof uid === "string") {
                if (uid.startsWith("acs:") && !uid.startsWith("8:")) {
                    uid = `8:${uid}`;
                }
                currentUserId = uid;
            }
        }
    } catch (e) {
        console.error("Error parsing token in initChat", e);
    }
    setMyUserId(currentUserId);

    try {
      const credential = new AzureCommunicationTokenCredential(tokenToUse);
      const client = new ChatClient(ENDPOINT_URL, credential);

      await client.startRealtimeNotifications();

      // Listener de mensajes
      client.on("chatMessageReceived", (e) => {
        console.log("Evento chatMessageReceived:", e);
        const currentThreadId = activeThreadIdRef.current;
        console.log(`Comparando Thread IDs: Evento[${e.threadId}] vs Activo[${currentThreadId}]`);

        // Solo agregar si pertenece al thread activo
        if (e.threadId === currentThreadId) {
          console.log("MATCH! Procesando mensaje para la vista actual...");
          
          const senderId = e.sender.communicationUserId;
          const resolvedName = getSenderName(senderId, e.senderDisplayName);

          const incomingMessage = {
            id: e.id,
            content: e.message,
            senderDisplayName: resolvedName,
            createdOn: new Date(e.createdOn),
            type: e.type,
          };
          
          setMessages((prev) => {
            // Evitar duplicados
            if (prev.some((m) => m.id === incomingMessage.id)) {
                console.log("Mensaje duplicado ignorado:", incomingMessage.id);
                return prev;
            }
            console.log("Agregando nuevo mensaje al estado:", incomingMessage);
            return [...prev, incomingMessage];
          });
        } else {
            console.log("Mensaje ignorado (pertenece a otro thread).");
        }
      });

      setChatClient(client);
      setIsConnected(true);

      // 1. Cargar usuarios predefinidos (excluyéndome a mí mismo)
      console.log("Inicializando contactos. Mi ID:", currentUserId);
      console.log("Lista total de predefinidos:", PREDEFINED_USERS);
      
      // Normalizar IDs para comparación (trim y lowercase por si acaso)
      const normalizedMyId = currentUserId.trim().toLowerCase();
      
      const availableContacts = PREDEFINED_USERS.filter(u => {
          const uId = u.id.trim().toLowerCase();
          // Filtrar mi propio usuario y los placeholders si quedaran
          return uId !== normalizedMyId && !uId.includes("reemplazar");
      }).map(u => ({
          ...u,
          threadId: null,
          isPredefined: true
      }));
      
      console.log("Contactos filtrados para mostrar:", availableContacts);
      setContacts(availableContacts);

      // 2. Cargar threads existentes
      await loadExistingThreads(client, currentUserId);

    } catch (err) {
      console.error(err);
      setError("Error al conectar: " + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const loadExistingThreads = async (client, myId) => {
    try {
        console.log("Cargando threads existentes...");
        const threadsIterator = client.listChatThreads();
        const threads = [];
        
        for await (const thread of threadsIterator) {
            if (!thread.deletedOn) {
                threads.push(thread);
            }
        }
        
        console.log(`Encontrados ${threads.length} threads. Analizando participantes...`);

        // Mapa para asociar ContactID -> ThreadID
        const contactThreadMap = {}; 

        for (const thread of threads) {
            try {
                const threadClient = client.getChatThreadClient(thread.id);
                // Listar participantes para saber con quién es el chat
                const participantsIterator = threadClient.listParticipants();
                let otherParticipantId = null;

                for await (const p of participantsIterator) {
                    const pId = p.id.communicationUserId;
                    // Normalizar para comparar
                    const normPId = pId.replace(/^8:/, '').trim().toLowerCase();
                    const normMyId = myId.replace(/^8:/, '').trim().toLowerCase();

                    if (normPId !== normMyId) {
                        otherParticipantId = normPId;
                        break; // Asumimos 1-on-1 para este PoC
                    }
                }

                if (otherParticipantId) {
                    // Buscar si este participante es uno de nuestros contactos predefinidos
                    const matchedContact = PREDEFINED_USERS.find(u => {
                        const uId = u.id.replace(/^8:/, '').trim().toLowerCase();
                        return uId === otherParticipantId;
                    });

                    if (matchedContact) {
                        // Si encontramos un thread para este contacto, lo guardamos.
                        // Si hay múltiples, por ahora nos quedamos con el primero encontrado.
                        if (!contactThreadMap[matchedContact.id]) {
                            contactThreadMap[matchedContact.id] = thread.id;
                        }
                    }
                }
            } catch (err) {
                console.warn(`Error analizando thread ${thread.id}:`, err);
            }
        }

        console.log("Mapa de Threads encontrados:", contactThreadMap);
        
        // Actualizar contactos con los ThreadIDs encontrados
        setContacts(prev => prev.map(c => {
            if (contactThreadMap[c.id]) {
                return { 
                    ...c, 
                    threadId: contactThreadMap[c.id], 
                    isThread: true 
                };
            }
            return c;
        }));

    } catch (e) {
        console.warn("Error cargando threads:", e);
    }
  };

  // --- Lógica de Selección de Contacto ---
  const handleContactSelect = async (contact) => {
    if (!chatClient) return;
    setIsLoading(true);
    setMessages([]);
    setActiveThreadId(null);
    setChatThreadClient(null);

    try {
        let threadId = contact.threadId;
        let threadClient;

        // Caso 1: Ya tiene un Thread asociado
        if (threadId) {
            threadClient = chatClient.getChatThreadClient(threadId);
        } 
        // Caso 2: Es un contacto nuevo (User ID), hay que crear el thread
        else if (contact.id) {
            const pId = contact.id.startsWith('acs:') ? `8:${contact.id}` : contact.id;
            const createChatThreadRequest = { topic: `Chat con ${contact.name}` };
            const createChatThreadOptions = { 
                participants: [{
                    id: { communicationUserId: pId },
                    displayName: contact.name
                }] 
            };
            
            const result = await chatClient.createChatThread(createChatThreadRequest, createChatThreadOptions);
            threadId = result.chatThread.id;
            threadClient = chatClient.getChatThreadClient(threadId);

            // Actualizar el contacto con el nuevo ThreadID
            setContacts(prev => prev.map(c => 
                c.id === contact.id ? { ...c, threadId: threadId } : c
            ));
        }

        if (threadClient) {
            setChatThreadClient(threadClient);
            setActiveThreadId(threadId);
            
            // Obtener información real de los participantes desde Azure para el título
            try {
                const participantsIterator = threadClient.listParticipants();
                let otherParticipantName = null;
                
                for await (const p of participantsIterator) {
                    const pId = p.id.communicationUserId;
                    // Normalizar para comparar con mi ID
                    const normPId = pId.replace(/^8:/, '').trim().toLowerCase();
                    const normMyId = myUserId.replace(/^8:/, '').trim().toLowerCase();

                    if (normPId !== normMyId) {
                        // Intentar usar el DisplayName del participante en el thread
                        otherParticipantName = p.displayName;
                        
                        // Si no tiene, buscamos en nuestros predefinidos
                        if (!otherParticipantName || otherParticipantName === "Desconocido") {
                             otherParticipantName = getSenderName(pId);
                        }
                        break; // Tomamos el primero que no sea yo (asumiendo 1-on-1)
                    }
                }

                if (otherParticipantName && otherParticipantName !== "Desconocido") {
                    setActiveChatTitle(otherParticipantName);
                } else {
                    // Fallback al Topic o nombre del contacto si no encontramos otro participante claro
                    const props = await threadClient.getProperties();
                    setActiveChatTitle(props.topic || contact.name);
                }
            } catch (e) {
                console.warn("Error obteniendo info del thread:", e);
                setActiveChatTitle(contact.name);
            }

            // Cargar historial
            const messagesIterator = threadClient.listMessages();
            const history = [];
            for await (const message of messagesIterator) {
                if (message.type === "text" || message.type === "html") {
                    const senderId = message.sender.communicationUserId;
                    const resolvedName = getSenderName(senderId, message.senderDisplayName);

                    history.push({
                        id: message.id,
                        content: message.content?.message,
                        senderDisplayName: resolvedName,
                        createdOn: message.createdOn,
                        type: message.type
                    });
                }
            }
            setMessages(history.reverse());
        }

    } catch (e) {
        console.error("Error al abrir chat:", e);
        setError("No se pudo abrir el chat: " + e.message);
    } finally {
        setIsLoading(false);
    }
  };

  const handleAddContact = () => {
      if(!newContactId || !newContactName) return;
      
      const newContact = {
          id: newContactId,
          name: newContactName,
          threadId: null
      };
      
      setContacts(prev => [...prev, newContact]);
      setNewContactId("");
      setNewContactName("");
  };

  const handleFileSelect = (e) => {
    if (e.target.files) {
        const files = Array.from(e.target.files);
        const newAttachments = files.map(file => ({
            file,
            url: URL.createObjectURL(file),
            id: Date.now() + Math.random()
        }));
        setSelectedFiles(prev => [...prev, ...newAttachments]);
    }
    // Reset para permitir seleccionar el mismo archivo si es necesario
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleRemoveFile = (idToRemove) => {
      setSelectedFiles(prev => {
          const target = prev.find(f => f.id === idToRemove);
          if (target && target.url) URL.revokeObjectURL(target.url);
          return prev.filter(f => f.id !== idToRemove);
      });
  };

  const handleSendMessage = async () => {
    if (!chatThreadClient || (!newMessage.trim() && selectedFiles.length === 0)) return;
    try {
      let contentToSend = newMessage;
      if (selectedFiles.length > 0) {
          // Procesar adjuntos: Todo a Base64 para permitir descarga (simulada)
          const attachmentPromises = selectedFiles.map(async (f) => {
              try {
                  // Límite de seguridad: 15KB. 
                  // Azure limita los mensajes a ~28KB. Base64 aumenta el tamaño un 33%.
                  // Si el archivo es mayor a 15KB, enviamos solo el nombre (como antes) para evitar errores.
                  if (f.file.size > 15000) {
                      return `[Archivo adjunto: ${f.file.name}]`;
                  }

                  const base64 = await new Promise((resolve) => {
                      const reader = new FileReader();
                      reader.onloadend = () => resolve(reader.result);
                      reader.readAsDataURL(f.file);
                  });
                  
                  if (f.file.type.startsWith('image/')) {
                      // Formato: [Imagen adjunta: nombre|base64]
                      return `[Imagen adjunta: ${f.file.name}|${base64}]`;
                  } else {
                      // Formato: [Archivo adjunto: nombre|base64]
                      return `[Archivo adjunto: ${f.file.name}|${base64}]`;
                  }
              } catch (e) {
                  console.error("Error leyendo archivo", e);
                  return `[Archivo adjunto: ${f.file.name}]`;
              }
          });
          
          const attachmentTags = (await Promise.all(attachmentPromises)).join(' ');
          contentToSend = `${attachmentTags} ${newMessage}`;

          // Validación final de seguridad
          if (contentToSend.length > 28000) {
             // Si aún así nos pasamos (ej: muchos archivos pequeños), cortamos por lo sano
             alert("El mensaje total es demasiado grande. Intenta enviar menos archivos a la vez.");
             return;
          }
      }

      await chatThreadClient.sendMessage({ content: contentToSend });
      
      setNewMessage("");
      
      // Limpiar archivos
      selectedFiles.forEach(f => URL.revokeObjectURL(f.url));
      setSelectedFiles([]);
    } catch (err) {
      console.error("Error enviando mensaje:", err);
      alert("Error al enviar mensaje.");
    }
  };

  const handleQuickLogin = (user) => {
      setToken(user.token);
      setDisplayName(user.name);
      initChat(user.token, user.name);
  };

  // --- Render ---
  if (!isConnected) {
    return (
      <Container className="py-5">
        <Row className="justify-content-center">
          <Col md={6}>
            <Card className="shadow">
              <CardBody>
                <CardTitle tag="h3" className="text-center mb-4">
                  Login Chat Azure
                </CardTitle>

                <div className="mb-4">
                    <h6 className="text-muted mb-2">Inicio Rápido:</h6>
                    <div className="d-flex flex-wrap">
                        {PREDEFINED_USERS.filter(u => u.token && !u.token.includes("reemplazar")).map((user, idx) => (
                            <Button 
                                key={idx} 
                                color="outline-primary" 
                                size="sm" 
                                className="mr-2 mb-2"
                                onClick={() => handleQuickLogin(user)}
                            >
                                {user.name}
                            </Button>
                        ))}
                    </div>
                    <hr />
                </div>

                <Alert color="info">
                  Ingresa tu token para conectar.
                </Alert>
                <Input
                  type="text"
                  placeholder="User Access Token"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="mb-2"
                />
                <Input
                  type="text"
                  placeholder="Tu Nombre"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mb-3"
                />
                {error && <Alert color="danger">{error}</Alert>}
                <Button color="primary" block onClick={initChat} disabled={isLoading}>
                  {isLoading ? <Spinner size="sm" /> : "Conectar"}
                </Button>
              </CardBody>
            </Card>
          </Col>
        </Row>
      </Container>
    );
  }

  console.log('mensajes render:', messages);

  return (
    <Container fluid className="p-4 d-flex flex-column" style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", backgroundColor: "#f0f2f5", overflow: "hidden" }}>
      <Row className="flex-grow-1" style={{ minHeight: 0 }}>
        {/* Sidebar de Contactos */}
        <Col md={4} className="d-flex flex-column h-100 pr-0">
          <Card className="h-100 shadow-sm border-0" style={{ overflow: "hidden" }}>
            <CardBody className="d-flex flex-column p-0" style={{ minHeight: 0 }}>
              <div className="p-3 border-bottom bg-light">
                <h5 className="mb-0">Mis Contactos</h5>
                <small className="text-muted">Conectado como: {displayName}</small>
                <div className="mt-1 text-truncate small text-muted">ID: {myUserId}</div>
              </div>
              
              <div className="flex-grow-1 overflow-auto">
                <ListGroup flush>
                  {contacts.map((contact, index) => (
                    <ListGroupItem
                      key={index}
                      action
                      active={activeThreadId === contact.threadId}
                      onClick={() => handleContactSelect(contact)}
                      className="border-0 border-bottom py-3"
                      style={{ cursor: "pointer" }}
                    >
                      <div className="d-flex justify-content-between align-items-center">
                        <h6 className="mb-0">{contact.name}</h6>
                        {contact.isThread && <Badge color="info" pill>Historial</Badge>}
                      </div>
                      <small className="text-muted text-truncate d-block">
                        {contact.threadId ? "Chat activo" : "Nuevo contacto"}
                      </small>
                    </ListGroupItem>
                  ))}
                  {contacts.length === 0 && (
                      <div className="p-3 text-center text-muted">No hay contactos</div>
                  )}
                </ListGroup>
              </div>

              <div className="p-3 border-top bg-light">
                <small className="fw-bold">Agregar Nuevo Contacto</small>
                <Input 
                    bsSize="sm" 
                    placeholder="Nombre" 
                    className="mb-1 mt-1"
                    value={newContactName}
                    onChange={e => setNewContactName(e.target.value)}
                />
                <InputGroup size="sm">
                    <Input 
                        placeholder="ID (8:acs:...)" 
                        value={newContactId}
                        onChange={e => setNewContactId(e.target.value)}
                    />
                    <Button color="primary" onClick={handleAddContact}>+</Button>
                </InputGroup>
              </div>
            </CardBody>
          </Card>
        </Col>

        {/* Área de Chat */}
        <Col md={8} className="h-100 pl-0">
          <Card className="h-100 shadow-sm border-0" style={{ overflow: "hidden" }}>
            <CardBody className="p-0" style={{ height: "100%", overflow: "hidden" }}>
              {activeThreadId ? (
                <div className="d-flex flex-column h-100">
                  <div className="p-3 border-bottom bg-white d-flex align-items-center" style={{ flexShrink: 0 }}>
                    <h5 className="mb-0">
                        {activeChatTitle || "Chat"}
                    </h5>
                  </div>

                  <div 
                    className="flex-grow-1 p-4 overflow-auto" 
                    style={{ backgroundColor: "#e5ddd5", minHeight: 0 }}
                  >
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`d-flex mb-3 ${
                          msg.senderDisplayName === displayName
                            ? "justify-content-end"
                            : "justify-content-start"
                        }`}
                      >
                        <div
                          className={`p-3 rounded shadow-sm ${
                            msg.senderDisplayName === displayName
                              ? "bg-success text-white"
                              : "bg-white text-dark"
                          }`}
                          style={{ maxWidth: "70%", minWidth: "120px" }}
                        >
                          <div className="fw-bold small mb-1">
                            {msg.senderDisplayName || "Desconocido"}
                          </div>
                          {(() => {
                              // 1. Procesar Imágenes: [Imagen adjunta: nombre|base64]
                              const imgRegex = /\[Imagen adjunta: (.*?)\|(.*?)\]/g;
                              const imgMatches = [...(msg.content || "").matchAll(imgRegex)];
                              
                              // 2. Procesar Archivos: [Archivo adjunto: nombre|base64]
                              // Regex actualizado para capturar opcionalmente el base64: |data...
                              const fileRegex = /\[Archivo adjunto: (.*?)(?:\|(data:.*?))?\]/g;
                              const fileMatches = [...(msg.content || "").matchAll(fileRegex)];

                              // Si no hay adjuntos, mostrar texto normal
                              if (imgMatches.length === 0 && fileMatches.length === 0) {
                                  return <div>{msg.content}</div>;
                              }

                              // Limpiar el contenido de los tags para mostrar el mensaje de texto restante
                              let textContent = msg.content
                                  .replace(imgRegex, '')
                                  .replace(fileRegex, '')
                                  .trim();

                              return (
                                  <div>
                                      {/* Renderizar Imágenes */}
                                      {imgMatches.map((m, idx) => (
                                          <div key={`img-${idx}`} className="mb-2 position-relative d-inline-block">
                                              <img 
                                                  src={m[2]} 
                                                  alt={m[1]} 
                                                  className="img-fluid rounded border" 
                                                  style={{ maxHeight: '250px', maxWidth: '100%', objectFit: 'contain' }} 
                                              />
                                              <a 
                                                  href={m[2]} 
                                                  download={m[1]}
                                                  className="btn btn-sm btn-light position-absolute shadow-sm"
                                                  style={{ bottom: '5px', right: '5px', opacity: 0.9 }}
                                                  title="Descargar"
                                              >
                                                  ⬇️
                                              </a>
                                          </div>
                                      ))}

                                      {/* Renderizar Archivos */}
                                      {fileMatches.map((m, idx) => (
                                          <div key={`file-${idx}`} className="p-2 mb-2 bg-light rounded border d-flex align-items-center justify-content-between text-dark" style={{minWidth: '200px'}}>
                                              <div className="d-flex align-items-center overflow-hidden me-2">
                                                  <span style={{ fontSize: '1.5rem', marginRight: '10px' }}>📄</span>
                                                  <span className="fw-bold text-truncate" style={{ maxWidth: '180px' }} title={m[1]}>
                                                      {m[1]}
                                                  </span>
                                              </div>
                                              {m[2] && (
                                                  <a 
                                                      href={m[2]} 
                                                      download={m[1]}
                                                      className="btn btn-sm btn-outline-secondary border-0"
                                                      title="Descargar"
                                                  >
                                                      ⬇️
                                                  </a>
                                              )}
                                          </div>
                                      ))}

                                      {/* Texto del mensaje */}
                                      {textContent && <div className="mt-1">{textContent}</div>}
                                  </div>
                              );
                          })()}
                          <div className={`text-end small mt-1 ${
                              msg.senderDisplayName === displayName ? "text-white-50" : "text-muted"
                          }`} style={{fontSize: '0.7rem'}}>
                            {msg.createdOn ? new Date(msg.createdOn).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : ""}
                          </div>
                        </div>
                      </div>
                    ))}
                    <div ref={(el) => el && el.scrollIntoView({ behavior: "smooth" })} />
                  </div>

                  <div className="p-3 border-top bg-light">
                    {/* Preview de Archivos */}
                    {selectedFiles.length > 0 && (
                        <div className="mb-2 d-flex flex-wrap gap-2">
                            {selectedFiles.map((fileObj) => (
                                <div key={fileObj.id} className="position-relative d-inline-block p-1 bg-white border rounded me-2 mb-2">
                                    {fileObj.file.type.startsWith('image/') ? (
                                        <img src={fileObj.url} alt="Preview" style={{ height: '60px', borderRadius: '4px' }} />
                                    ) : (
                                        <div className="d-flex align-items-center p-2" style={{ height: '60px', minWidth: '100px' }}>
                                            <span style={{ fontSize: '24px', marginRight: '8px' }}>📄</span>
                                            <span className="small fw-bold text-truncate" style={{ maxWidth: '100px' }}>{fileObj.file.name}</span>
                                        </div>
                                    )}
                                    <Button 
                                        close 
                                        size="sm" 
                                        className="position-absolute bg-danger text-white border-0" 
                                        style={{ top: '-8px', right: '-8px', borderRadius: '50%', width: '20px', height: '20px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px' }}
                                        onClick={() => handleRemoveFile(fileObj.id)}
                                    />
                                </div>
                            ))}
                        </div>
                    )}

                    <InputGroup>
                      <Button color="light" className="border" onClick={() => fileInputRef.current.click()}>
                        📎
                      </Button>
                      <input 
                        type="file" 
                        multiple
                        ref={fileInputRef} 
                        style={{ display: 'none' }} 
                        onChange={handleFileSelect} 
                      />
                      <Input
                        type="text"
                        placeholder="Escribe un mensaje..."
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        onKeyPress={(e) => e.key === "Enter" && handleSendMessage()}
                      />
                      <Button color="primary" onClick={handleSendMessage}>
                        Enviar
                      </Button>
                    </InputGroup>
                  </div>
                </div>
              ) : (
                <div className="d-flex flex-column align-items-center justify-content-center h-100 text-muted">
                  <h4>Bienvenido al Chat</h4>
                  <p>Selecciona un contacto a la izquierda para comenzar.</p>
                </div>
              )}
            </CardBody>
          </Card>
        </Col>
      </Row>
    </Container>
  );
};

export default Chat;
