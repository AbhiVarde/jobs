"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { FAQS } from "@/constants/faqs";
import Link from "next/link";

export default function FAQPage() {
  return (
    <>
      <div className="mb-4 md:mb-6">
        <pre
          aria-hidden="true"
          className="
              text-[4px]
              leading-[120%]
              text-black dark:text-white
              select-none
              whitespace-pre
              font-(--font-geist-mono)
              not-italic
              [letter-spacing:0]
              [font-variant-ligatures:none]
              [text-rendering:optimizeSpeed]
              [-webkit-font-smoothing:none]
              [-moz-osx-font-smoothing:unset]
            "
        >
          {`███████╗ █████╗  ██████╗ 
██╔════╝██╔══██╗██╔═══██╗
█████╗  ███████║██║   ██║
██╔══╝  ██╔══██║██║▄▄ ██║
██║     ██║  ██║╚██████╔╝
╚═╝     ╚═╝  ╚═╝ ╚══▀▀═╝ `}
        </pre>
        <h1 className="sr-only">FAQ</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Frequently asked questions about Jobs
        </p>
      </div>

      <Accordion type="single" collapsible className="w-full space-y-2">
        {FAQS.map((faq) => (
          <AccordionItem key={faq.id} value={faq.id}>
            <AccordionTrigger className="text-left hover:no-underline py-4">
              <span className="font-medium">{faq.question}</span>
            </AccordionTrigger>
            <AccordionContent className="text-muted-foreground pb-4">
              {faq.answer}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>

      <div className="mt-8 text-center">
        <p className="text-sm text-muted-foreground">
          Need help with jobs.md format?{" "}
          <Link href="/docs" className="text-primary hover:underline">
            View docs
          </Link>
        </p>
      </div>
    </>
  );
}
