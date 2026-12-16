import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createContact } from "@/lib/db";
import { sendContactNotification } from "@/lib/contact-notifications";

const contactSchema = z.object({
  name: z.string().min(2, "El nombre debe tener al menos 2 caracteres"),
  email: z.string().email("Email invalido"),
  phone: z.string().optional(),
  message: z.string().min(10, "El mensaje debe tener al menos 10 caracteres"),
  propertyId: z.string().optional(),
});

const callSchema = contactSchema.pick({name:true}).extend({
  source: z.literal("inversion"),
  phone: z.string().trim().regex(/^[+()0-9 .-]+$/).refine(v=>/^\d{8,15}$/.test(v.replace(/\D/g,""))),
  goal: z.enum(["Reventa","Renta","Necesito orientación"]),
  capital: z.string().trim().min(1).max(80)
}).transform(v=>({name:v.name,phone:v.phone,email:"",propertyId:undefined,
  message:["Solicitud de llamada por inversión en pozo", "Objetivo: "+v.goal,"Capital disponible: "+v.capital].join("\n")}));

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validatedData = body?.source==="inversion" ? callSchema.parse(body) : contactSchema.parse(body);

    const contact = await createContact({
      name: validatedData.name,
      email: validatedData.email,
      phone: validatedData.phone,
      message: validatedData.message,
      propertyId: validatedData.propertyId,
    });

    if (!contact) {
      return NextResponse.json(
        { error: "Error al guardar el mensaje" },
        { status: 500 }
      );
    }

    let notificationSent = false;
    try {
      const notification = await sendContactNotification({
        name: validatedData.name,
        email: validatedData.email,
        phone: validatedData.phone,
        message: validatedData.message,
        propertyId: validatedData.propertyId,
      });
      notificationSent = notification.sent;
    } catch (notificationError) {
      console.error("Error sending contact notification:", notificationError);
    }

    return NextResponse.json(
      { message: "Mensaje enviado correctamente", notificationSent },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Datos invalidos", details: error.errors },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: "Error al enviar el mensaje" },
      { status: 500 }
    );
  }
}
